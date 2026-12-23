#!/usr/bin/env node
// Applies what is known of Forever's items to the finished data/items.json (scripts/data/lib/items-forever.mjs): the
// items Blizzard has shown (static/item-changes.json), Blizzard's published item rules and, with --wowsims, the live
// game's numbers and Forever's own items from the open simulator's database (scripts/data/lib/wowsims.mjs), then the
// items only the game client lists yet (static/client-items.json, written by scripts/data/client/client-items.py) and
// the first raids' loot by boss as players have reported it (static/raid-loot.json). build.mjs does the first two
// when it builds the items; this runs on data/ alone and does nothing a second time.
//
//   node scripts/data/items.mjs --wowsims path/to/wowsims-forever [--data data] [--dry]
//
// --wowsims: a clone of https://github.com/wowsims/forever (MIT). Once data/ carries the live game's numbers
// (meta.sources.wowsims) the flag is needed every time: without it this stops, so that they are not lost unseen.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gameEffects, gamePictures } from './lib/effects.mjs';
import { foreverItems } from './lib/items-forever.mjs';
import { kindOf, newItem } from './lib/wowsims.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const dry = process.argv.includes('--dry');
const data = path.resolve(arg('--data') ?? path.join(here, '..', '..', 'data'));
const read = (f) => JSON.parse(readFileSync(path.join(data, f), 'utf8'));
const write = (f, v) => !dry && writeFileSync(path.join(data, f), JSON.stringify(v));

const meta = read('meta.json');
const sims = arg('--wowsims');
if (!sims && meta.sources.wowsims) {
  console.error(`data/ carries the live game's numbers (wowsims/forever ${meta.sources.wowsims.commit.slice(0, 10)}): run this with --wowsims <a clone of it>.`);
  process.exit(1);
}

let items = read('items.json').filter((it) => !it.ws && !it.gc);
const fixed = (f) => JSON.parse(readFileSync(path.join(here, 'static', f), 'utf8'));
const shown = fixed('item-changes.json').items;

let live = null;
let db;
if (sims) {
  db = JSON.parse(readFileSync(path.join(sims, 'assets', 'database', 'db.json'), 'utf8'));
  const git = (...a) => execFileSync('git', ['-C', sims, ...a], { encoding: 'utf8' }).trim();
  const [commit, date] = git('log', '-1', '--format=%H %cs').split(' ');
  // the commit that last wrote the database names the client build and the day of Blizzard's hotfixes in it
  const wrote = git('log', '-1', '--format=%s', '--grep=Update items to', '--', 'assets/database/db.json');
  const build = /Update items to ([\d.]+)/.exec(wrote)?.[1];
  const hotfixes = /hotfixes (?:as of|up to) ([\d-]+)/.exec(wrote)?.[1];
  if (!build) throw new Error(`wowsims: no "Update items to <build>" commit for assets/database/db.json`);
  live = {
    byId: new Map(db.items.filter((w) => kindOf(w)).map((w) => [w.id, w])),
    source: ['The game’s item data, as the open simulator reads it', 'https://github.com/wowsims/forever'],
    build,
    commit,
    date,
    hotfixes,
  };
}

// The game client's own rows. Where the client's row of an item the simulator has gives other stats, the client's is
// the newer one (the simulator's database is a day's snapshot): its numbers stand in for the simulator's.
const client = live ? fixed('client-items.json') : null;
if (client) {
  for (const [id, o] of Object.entries(client.updates)) {
    const w = live.byId.get(Number(id));
    if (w) live.byId.set(Number(id), { ...w, scalingOptions: { ...w.scalingOptions, 0: { ...w.scalingOptions?.['0'], ...o } }, newer: 1 });
  }
}

const r = foreverItems(items, shown, live);
console.log(`items: ${r.items} changed (shown by Blizzard ${r.shown}; by the rules: hit ${r.hit}, crit ${r.crit}, healing ${r.healing}, weapon skill still Classic's ${r.weaponSkill}; the live game's numbers ${r.live})`);
if (r.missing.length) console.log(`not in the item data: ${r.missing.join(', ')}`);

if (live) {
  const minor = read('minor-items.json');
  const npcs = read('npcs.json');
  const zoneNames = read('zone-names.json');
  const factions = read('factions.json');
  const vendors = read('vendors.json');
  const simNpc = new Map(db.npcs.map((n) => [n.id, n]));
  const simZone = new Map(db.zones.map((z) => [z.id, z.name]));
  const simFaction = new Map(db.factions.map((f) => [f.id, f.name]));
  let named = 0;
  const ctx = {
    npcName: (id) => npcs[String(id)]?.[0] ?? simNpc.get(id)?.name,
    zoneOf: (id) => npcs[String(id)]?.[6] || simNpc.get(id)?.zoneId || 0,
    // a place the simulator names and the data did not is named after it
    zoneKnown: (z) => {
      if (zoneNames[String(z)]) return true;
      if (!simZone.has(z)) return false;
      zoneNames[String(z)] = simZone.get(z);
      named++;
      return true;
    },
    factionName: (id) => factions[String(id)]?.n ?? simFaction.get(id),
  };
  const have = new Set(items.map((it) => it.i));
  // When the simulator first saw each item in the client's data: the first raids' loot came with the raids.
  const firstSeen = new Map(JSON.parse(readFileSync(path.join(sims, 'assets', 'database', 'item_first_seen.json'), 'utf8')).map((x) => [x.id, x.firstSeen]));
  const raidsOpen = Date.parse(`${meta.raidsOpen}T00:00:00Z`) / 1000;
  // Developer leftovers the client still carries, and what is not gear a character finds (item level 1: shop and
  // collector's pieces).
  // "OLD" and "TEST" in capitals only: Old Gloomlurker Eye is a raid trinket.
  const LEFTOVER = /\btest\b|\[PH\]|DEPRECATED|^Bland Dagger$|^Template Item$/i;
  const LEFTOVER_CAPS = /^(Monster - |OLD|TEST)/;
  const leftover = (name) => LEFTOVER.test(name) || LEFTOVER_CAPS.test(name);
  const RAIDS = 'Hyjal Summit, the Barrow Deeps or Onyxia’s Lair';
  // The first raids' loot was item level 65 when they opened. Since Blizzard's rework of 14 December the second half
  // of each raid drops 68 and 70, the last bosses 72 and a few pieces 75.
  const raidLevel = (l) => l >= 65 && l <= 75;
  // the vendors' lists written for Forever's own items by an earlier run are written again
  for (const id of Object.keys(vendors)) if (live.byId.has(Number(id)) && !have.has(Number(id))) delete vendors[id];
  let added = 0;
  let unsourced = 0;
  let raid = 0;
  const droppedBy = new Map(); // creature -> Forever's own items it drops
  for (const w of live.byId.values()) {
    if (have.has(w.id) || minor[String(w.id)] || !(w.quality >= 2)) continue;
    if (leftover(w.name)) continue;
    const made = newItem(w, ctx);
    if (!made) continue;
    const it = made.item;
    if (!it.src && it.l <= 1) continue;
    if (w.newer) it.gu = 1;
    // The first raids' loot: epics of a raid's item level for level 60 that entered the client's data when the raids
    // opened or since, with no source in the simulator's database. Which boss, or which of the three raids, is not in it.
    if (!it.src && w.quality === 4 && raidLevel(it.l) && w.reqLvl === 60 && (w.phase ?? 1) === 1 && (firstSeen.get(w.id) ?? 0) >= raidsOpen) {
      it.src = [2];
      it.sm = [{ t: 8, n: RAIDS }];
      raid++;
    }
    items.push(it);
    for (const npc of made.droppers) droppedBy.set(npc, [...(droppedBy.get(npc) ?? []), it]);
    if (made.vendors.length) vendors[String(w.id)] = made.vendors;
    if (!it.src) unsourced++;
    added++;
  }
  // Forever's items that only the game client lists yet: what the simulator's database does not have (it keeps one item
  // of a name in a set, so the raid's Tier 1 gloves, boots, legs and shoulders are missing from it) and what Blizzard
  // has sent the client since.
  const now = new Set(items.map((it) => it.i));
  const byName = new Map();
  for (const it of items) byName.set(it.n, [...(byName.get(it.n) ?? []), it]);
  // an earlier run's rows from the client are written again from this client: a row it kept as a plain item may be gear now
  for (const [id, note] of Object.entries(read('item-notes.json'))) if (note.gc && minor[id]) delete minor[id];
  for (const [id, row] of Object.entries(client.minor)) if (JSON.stringify(minor[id]) === JSON.stringify(row)) delete minor[id];
  const plainNames = new Set(Object.values(minor).map((m) => m[0]));
  let fromClient = 0;
  let twins = 0;
  for (const w of client.gear) {
    if (now.has(w.id) || minor[String(w.id)] || leftover(w.name)) continue;
    // A second item of a name is left out, unless it is the raid's version of a set piece: the same set, another level.
    const same = byName.get(w.name) ?? [];
    if ((same.length || plainNames.has(w.name)) && !(w.setId && same.some((t) => t.set === w.setId))) {
      twins++;
      continue;
    }
    const made = newItem(w, ctx);
    if (!made) continue;
    const it = made.item;
    if (!it.src && it.l <= 1) continue;
    delete it.ws;
    it.gc = 1;
    if (w.quality === 4 && raidLevel(it.l) && w.reqLvl === 60) {
      it.src = [2];
      it.sm = [{ t: 8, n: RAIDS }];
      raid++;
    }
    items.push(it);
    now.add(it.i);
    fromClient++;
  }
  const plain = [];
  for (const [id, row] of Object.entries(client.minor)) {
    if (minor[id] || now.has(Number(id)) || leftover(row[0]) || plainNames.has(row[0]) || byName.has(row[0])) continue;
    // a weapon or armor piece of item level 1 that is rare or better is a developer's piece
    if ((row[3] === 2 || row[3] === 4) && row[1] >= 3 && row[5] <= 1) continue;
    minor[id] = row;
    plain.push(id);
  }
  // The consumables the simulator knows and nothing else lists: their name, picture and level.
  const iconOf = new Map((db.itemIcons ?? []).map((x) => [x.id, x.icon]));
  const CONSUMABLE = { 1: 1, 2: 3, 3: 5, 11: 2 }; // the simulator's potion, flask, food, elixir -> the game's subclass
  const consumableRow = (c) => [c.name, 1, iconOf.get(c.id) ?? 'inv_misc_questionmark', 0, CONSUMABLE[c.type] ?? 8, c.lvl ?? 0, 0, 0, 1, 0];
  for (const c of db.consumables ?? []) if (JSON.stringify(minor[String(c.id)]) === JSON.stringify(consumableRow(c))) delete minor[String(c.id)]; // an earlier run's
  const consumables = [];
  const plainNow = new Set(Object.values(minor).map((m) => m[0]));
  for (const c of db.consumables ?? []) {
    if (minor[String(c.id)] || now.has(c.id) || !c.name || leftover(c.name) || plainNow.has(c.name) || byName.has(c.name)) continue;
    plainNow.add(c.name);
    minor[String(c.id)] = consumableRow(c);
    consumables.push(String(c.id));
  }
  console.log(`the game client's rows (${client.build}, read ${client.read}): ${fromClient} gear items added, ${plain.length} other items, ${twins} left out as a second item of a name; ${consumables.length} consumables from the simulator`);

  // Tier 1's raid pieces come from the tokens the raids drop: a piece's slot and class name its token. The simulator's
  // database names a boss on the piece itself since December 2026: the boss drops the token, so its word goes to the
  // token (below, with the raids' loot) and the piece keeps its token.
  const report = fixed('raid-loot.json');
  const raidZone = report.sim?.zones ?? {};
  const tokenOf = new Map(); // a Tier 1 piece -> its token
  const TOKEN_SLOT = { 1: 'Helm', 3: 'Pauldrons', 5: 'Chestguard', 20: 'Chestguard', 10: 'Gloves', 7: 'Leggings', 8: 'Boots' };
  const TOKEN_GROUP = [['Warden', 4 | 128 | 1024], ['Sentinel', 2 | 8 | 16], ['Harbinger', 1 | 64 | 256]];
  const tokenId = new Map(Object.entries(minor).filter(([, m]) => /^Corrupted \w+ of the \w+$/.test(m[0])).map(([id, m]) => [m[0], Number(id)]));
  let tokens = 0;
  for (const it of items) {
    if (!(it.ws || it.gc) || !it.set || !raidLevel(it.l) || it.q !== 4 || !it.cls || !TOKEN_SLOT[it.s]) continue;
    const group = TOKEN_GROUP.find(([, mask]) => it.cls & mask)?.[0];
    const name = group && `Corrupted ${TOKEN_SLOT[it.s]} of the ${group}`;
    const drops = (live.byId.get(it.i)?.sources ?? []).map((s) => s.drop);
    const inRaids = (it.sm ?? []).some((x) => x.t === 8) || (drops.length > 0 && drops.every((d) => d && raidZone[String(d.zoneId)]));
    if (!name || !tokenId.has(name) || !inRaids) continue;
    it.src = [2];
    it.sm = [{ t: 9, id: tokenId.get(name), n: name }];
    tokenOf.set(it.i, tokenId.get(name));
    tokens++;
  }
  // no creature drops the piece itself
  for (const [npc, list] of droppedBy) {
    const rest = list.filter((it) => !tokenOf.has(it.i));
    if (rest.length) droppedBy.set(npc, rest);
    else droppedBy.delete(npc);
  }
  console.log(`Tier 1: ${tokens} raid pieces named after their token`);

  items.sort((a, b) => a.i - b.i);
  console.log(`the first raids: ${raid} items in all (the simulator's and the client's)`);
  meta.counts.itemsNew = added + fromClient;
  meta.sources.client = { name: 'The game client’s own item rows', build: client.build, read: client.read, gear: fromClient, other: plain.length };
  if (client.read > meta.extracted) meta.extracted = client.read;
  meta.sources.wowsims = {
    name: 'wowsims/forever',
    url: 'https://github.com/wowsims/forever',
    license: 'MIT',
    commit: live.commit,
    date: live.date,
    build: live.build,
    ...(live.hotfixes ? { hotfixes: live.hotfixes } : {}),
  };
  if (live.date > meta.extracted) meta.extracted = live.date;
  console.log(`Forever's own items from the simulator: ${added} added (${unsourced} with no source in its database), ${named} places named after it; client ${live.build}, wowsims/forever ${live.commit.slice(0, 10)} of ${live.date}`);
  // Who drops them: on the creature's page and on its boss's list in the dungeon, with no chance (0: the simulator's
  // database has none). Lists written by an earlier run are written again.
  const own = new Set(items.filter((it) => it.ws || it.gc).map((it) => it.i));
  const best = (a, b) => b.q - a.q || b.l - a.l || a.n.localeCompare(b.n);
  const npcLoot = read('npc-loot.json');
  for (const [npc, rows] of Object.entries(npcLoot)) {
    npcLoot[npc] = rows.filter((row) => !own.has(row[0]));
    if (!npcLoot[npc].length) delete npcLoot[npc];
  }
  for (const [npc, list] of droppedBy) npcLoot[String(npc)] = [...(npcLoot[String(npc)] ?? []), ...list.sort(best).map((it) => [it.i, 0, 0])];
  const encounters = read('encounters.json');
  let onBosses = 0;
  for (const d of Object.values(encounters.dungeons)) {
    for (const wing of d.wings) {
      for (const boss of wing.bosses) {
        boss.loot = boss.loot.filter((row) => !own.has(row[0]));
        const seen = new Set(boss.loot.map((row) => row[0]));
        for (const n of boss.npcs) {
          for (const it of [...(droppedBy.get(n.id) ?? [])].sort(best)) {
            if (seen.has(it.i)) continue;
            seen.add(it.i);
            boss.loot.push(boss.npcs.length > 1 ? [it.i, 0, 0, n.id] : [it.i, 0, 0]);
            onBosses++;
          }
        }
      }
    }
  }
  console.log(`drops: ${droppedBy.size} creatures drop ${[...droppedBy.values()].reduce((n, l) => n + l.length, 0)} of them, ${onBosses} on dungeon and raid bosses' lists`);

  // The first raids' loot by boss, as players have reported it (static/raid-loot.json): on the item, first among its
  // sources, and on the boss's list, with no chance (0: nobody has one). A boss the data has as a creature (Onyxia)
  // keeps its creature line; the new raids' bosses are known by name only.
  const dungeons = read('dungeons.json');
  const byId = new Map(items.map((it) => [it.i, it]));
  // What else is known of the items that are not gear (data/item-notes.json): where a row with no world database
  // behind it comes from, a token's classes, and below the raid bosses it is reported from.
  const notes = {};
  for (const id of plain) notes[id] = { gc: 1 };
  for (const id of consumables) notes[id] = { ws: 1 };
  for (const [id, mask] of Object.entries(client.cls)) if (notes[id]) notes[id].cls = mask;
  // The simulator's database names the boss of a growing share of that loot: by its creature, or by the fight's name
  // where there is none ("Council of Thorns", "Trash"). Its lists join the reported ones. raid-loot.json's sim says
  // which place of its is which raid, and which boss of ours a name of its is where the two differ. Where the two
  // name different bosses for an item, the simulator's is the later word. Its own line for such a drop (a creature
  // the data has no page for, or the place alone) gives way to the raid's line below.
  const simZones = report.sim?.zones ?? {};
  const simBoss = report.sim?.bosses ?? {};
  const simCreatures = new Set();
  const fromSim = {};
  for (const w of live.byId.values()) {
    if (!byId.has(w.id)) continue;
    for (const s of w.sources ?? []) {
      const slug = s.drop ? simZones[String(s.drop.zoneId)] : undefined;
      const theirs = slug ? (s.drop.npcId ? simNpc.get(s.drop.npcId)?.name : s.drop.otherName) : undefined;
      if (!theirs) continue;
      if (s.drop.npcId) simCreatures.add(s.drop.npcId);
      ((fromSim[slug] ??= {})[simBoss[theirs] ?? theirs] ??= new Set()).add(tokenOf.get(w.id) ?? w.id);
    }
  }
  let reported = 0;
  let simOnly = 0;
  for (const [slug, told] of Object.entries(report.raids)) {
    const d = encounters.dungeons[slug];
    const raidName = dungeons.find((x) => x.slug === slug)?.name;
    if (!d || !raidName) throw new Error(`raid-loot.json: no raid ${slug}`);
    const simNamed = new Set(Object.values(fromSim[slug] ?? {}).flatMap((ids) => [...ids]));
    const toldAll = new Set(Object.values(told).flat());
    const bosses = {};
    for (const [bossName, ids] of Object.entries(told)) bosses[bossName] = ids.filter((id) => !simNamed.has(id) || fromSim[slug]?.[bossName]?.has(id));
    for (const [bossName, ids] of Object.entries(fromSim[slug] ?? {})) {
      if (bossName !== 'trash' && !d.wings.flatMap((w) => w.bosses).some((b) => b.n === bossName)) throw new Error(`raid-loot.json: the simulator names ${bossName} in ${slug}: say in sim.bosses which boss that is`);
      const have = new Set(bosses[bossName] ?? []);
      for (const id of [...ids].sort((a, b) => a - b)) {
        if (have.has(id)) continue;
        (bosses[bossName] ??= []).push(id);
        if (!toldAll.has(id)) simOnly++;
      }
    }
    const all = new Set(Object.values(bosses).flat());
    d.trash = d.trash.filter((row) => !(row.p === 0 && !row.by?.length));
    for (const wing of d.wings) {
      for (const boss of wing.bosses) {
        boss.loot = boss.loot.filter((row) => !(row[1] === 0 && all.has(row[0])));
        for (const n of boss.npcs) if (n.id && npcLoot[String(n.id)]) npcLoot[String(n.id)] = npcLoot[String(n.id)].filter((row) => !(row[1] === 0 && all.has(row[0])));
      }
    }
    for (const [bossName, ids] of Object.entries(bosses)) {
      const boss = bossName === 'trash' ? null : d.wings.flatMap((w) => w.bosses).find((b) => b.n === bossName);
      if (bossName !== 'trash' && !boss) throw new Error(`raid-loot.json: ${slug} has no boss ${bossName}`);
      const npc = boss?.npcs.find((n) => n.id);
      for (const id of ids) {
        const it = byId.get(id);
        if (!it && !minor[String(id)]) throw new Error(`raid-loot.json: item ${id} (${slug}, ${bossName}) is not in the data`);
        if (it) {
          const z = npc ? npcs[String(npc.id)]?.[6] : 0;
          const line = npc ? { t: 1, id: npc.id, n: npc.n, ...(z ? { z } : {}), bd: 1 } : { t: 8, n: raidName, d: slug, ...(boss ? { b: bossName } : {}) };
          // a merchant's line stays a merchant's once the item also drops
          const sold = (it.src ?? []).includes(5) && !(it.src ?? []).includes(2);
          const rest = (it.sm ?? [])
            .filter((x) => x.t !== 8 && x.t !== 9 && !(x.t === 1 && npc && x.id === npc.id))
            .filter((x) => !(x.t === 1 && simCreatures.has(x.id)) && !(x.t === undefined && simZones[String(x.z)]))
            .map((x) => (x.t === 1 && sold ? { ...x, v: 1 } : x));
          const mine = (it.sm ?? []).find((x) => x.t === 1 && npc && x.id === npc.id);
          it.sm = [mine ?? line, ...rest];
          it.src = [...new Set([2, ...(it.src ?? [])])].sort((a, b) => a - b);
          if (it.av === 'e' || it.av === 'r') it.av = 'c';
        } else notes[String(id)] = { ...notes[String(id)], from: [...(notes[String(id)]?.from ?? []), { d: slug, n: raidName, ...(boss ? { b: bossName } : {}) }] };
        if (boss) {
          if (!boss.loot.some((row) => row[0] === id)) boss.loot.push([id, 0, 0]);
          if (npc && !(npcLoot[String(npc.id)] ?? []).some((row) => row[0] === id)) npcLoot[String(npc.id)] = [...(npcLoot[String(npc.id)] ?? []), [id, 0, 0]];
        } else d.trash.push({ i: id, p: 0, by: [] });
        reported++;
      }
    }
    d.loot = { read: report.read, by: report.by, ...(fromSim[slug] ? { sim: live.date } : {}) };
  }
  // A raid item made from another one (raid-loot.json, made): its line is the item it is made from.
  for (const [id, [fromId]] of Object.entries(report.made ?? {})) {
    if (id === '_') continue;
    const it = byId.get(Number(id));
    const from = byId.get(fromId);
    if (!it || !from) throw new Error(`raid-loot.json: made: ${id} or ${fromId} is not in the data`);
    it.sm = [{ t: 7, id: fromId, n: from.n }];
  }
  meta.sources.raidLoot = { name: report.source[0], url: report.source[1], read: report.read, items: reported, ...(simOnly ? { sim: simOnly, simRead: live.date } : {}) };
  console.log(`the first raids' loot by boss: ${reported} drops (reported, read ${report.read}; ${simOnly} more named by the simulator's database of ${live.date})`);
  // What each item does, in the game's own words.
  const effects = fixed('client-effects.json');
  const told = gameEffects(items, effects, effects.build);
  console.log(`effects in the game's own words (${effects.build}, read ${effects.read}): ${told.items} items, ${told.changed} of Classic's read otherwise in the game, ${told.reported} as players read it, ${told.kept} kept their lines`);
  // The picture of an item the open data names none for: the game's own icon file of the item.
  const pictures = fixed('client-icons.json');
  const pictured = gamePictures(items, minor, pictures.icons);
  meta.sources.gameTables = { name: 'The game’s own tables, read on wago.tools', url: 'https://wago.tools/db2', build: pictures.build, read: pictures.read };
  console.log(`pictures from the game's tables (${pictures.build}, read ${pictures.read}): ${pictured} items named`);
  write('item-notes.json', notes);
  write('minor-items.json', minor);
  write('npc-loot.json', npcLoot);
  write('encounters.json', encounters);
  write('vendors.json', vendors);
  write('zone-names.json', zoneNames);
}

meta.counts.itemsGameEffects = items.filter((it) => it.fg).length;
meta.counts.items = items.length;
meta.counts.itemsUpdated = items.filter((it) => it.fr).length;
meta.counts.itemsLive = items.filter((it) => it.lv).length;
write('items.json', items);
write('meta.json', meta);
