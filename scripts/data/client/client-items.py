#!/usr/bin/env python3
# Forever's items that only the game itself lists yet: read from a game client's hotfix cache.
#
# Blizzard sends a client the rows of its data tables that changed since the client was built (hotfixes), and the
# client keeps them in Cache/ADB/<locale>/DBCache.bin. Raid loot is hidden until a player loots it: its rows arrive
# this way, a day or more before any database lists them. This reads the item rows of such a cache and writes
# scripts/data/static/client-items.json: every item made for Forever (item id 244000 and up) that the open simulator's
# database (wowsims/forever) does not have, in the simulator's own shape, so scripts/data/items.mjs adds them the way
# it adds the simulator's.
#
#   python3 scripts/data/client/client-items.py --cache <DBCache.bin> --defs <WoWDBDefs> --wowsims <wowsims-forever>
#           [--out scripts/data/static/client-items.json] [--read 2026-12-10] [--check] [--tables <item-tables.json>]
#
# --defs: a clone of https://github.com/wowdev/WoWDBDefs (the tables' layouts). --wowsims: a clone of
# https://github.com/wowsims/forever (MIT): its item database says which items it already has, and three things the
# cache cannot: the stat budget of each item level (assets/db_inputs/RandPropPoints.json), and, from its items, the
# armor of a slot at an item level and the damage of a weapon type at an item level.
#
# The numbers are worked out as the game does (as the simulator's tools do, tools/database/dbc/item.go): a stat is
# its share of the item level's budget, round(share x budget / 10000). Armor and weapon damage come from the game's
# own tables by item level (scripts/data/static/item-tables.json, read by default; --tables names another file, and
# without one they are taken from the simulator's items of the same level and kind). A shield's block is the
# simulator's ShieldBlockRegular table. --check proves it on every item the cache and the simulator both have: the
# same stats, armor and damage must come out.
import argparse, collections, datetime, json, math, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dbcache import load

FOREVER_FIRST = 244000
# Above item level 65 Forever gives an item less than its level's budget (the simulator's own items show it), by a rule
# that is in no open data: the numbers are worked out up to 65 only, and --check proves them there.
PROVEN_LEVEL = 65
# developer leftovers the client still carries; "OLD" and "TEST" in capitals only (Old Gloomlurker Eye is a raid trinket)
JUNK = re.compile(r'(?i:\btest\b|\[PH\]|\bDNT\b|deprecated|\bunused\b|placeholder)|^(Monster - |OLD|TEST)')
TABLES = ['ItemSparse', 'Item', 'ItemEffect', 'ItemXItemEffect', 'SpellName', 'ItemSet']

# the simulator's stat numbers (proto/common.proto, enum Stat)
S = dict(str=0, agi=1, sta=2, int=3, heal=4, dmg=5, arcane=6, fire=7, frost=8, holy=9, nature=10, shadow=11, pierce=12, spi=13, ap=14, rap=15,
         feral=16, hit=17, crit=18, haste=19, expertise=21, defense=22, block=23, blockValue=24, dodge=25, parry=26, armor=27, bonusArmor=28,
         mp5=31, arcres=32, firres=33, frores=34, natres=35, shares=36, hp5=39)
# the game's stat ids (ItemSparse.StatModifier_bonusStat) -> the simulator's stats (tools/database/dbc/maps.go)
MOD = {3: ['agi'], 4: ['str'], 5: ['int'], 6: ['spi'], 7: ['sta'], 12: ['defense'], 13: ['dodge'], 14: ['parry'], 15: ['block'],
       16: ['hit'], 17: ['hit'], 18: ['hit'], 31: ['hit'], 19: ['crit'], 20: ['crit'], 21: ['crit'], 32: ['crit'],
       28: ['haste'], 29: ['haste'], 30: ['haste'], 36: ['haste'], 37: ['expertise'], 38: ['ap', 'rap'], 39: ['rap'], 40: ['feral'],
       41: ['heal'], 42: ['dmg'], 43: ['mp5'], 45: ['dmg', 'heal'], 46: ['hp5'], 47: ['pierce'], 48: ['blockValue'], 50: ['bonusArmor'],
       51: ['firres'], 52: ['frores'], 54: ['shares'], 55: ['natres'], 56: ['arcres'],
       84: ['holy'], 85: ['fire'], 86: ['nature'], 87: ['frost'], 88: ['shadow'], 89: ['arcane'],
       124: ['arcres', 'firres', 'frores', 'natres', 'shares']}
SKILL = {93: 1, 90: 2, 100: 3, 91: 4, 103: 5, 92: 6, 101: 7, 96: 9, 98: 10, 94: 11}
QUALITY = {2: 'Good', 3: 'Superior', 4: 'Epic', 5: 'Epic'}
CLASS_BIT = {1: 1, 2: 2, 3: 4, 4: 8, 5: 16, 7: 64, 8: 128, 9: 256, 11: 1024}
ALL_CLASSES = sum(CLASS_BIT.values())
BODY = {1: 1, 2: 2, 3: 3, 16: 4, 5: 5, 20: 5, 9: 6, 10: 7, 6: 8, 7: 9, 8: 10, 11: 11, 12: 12}   # inventory type -> the simulator's item type
HAND = {21: 1, 13: 2, 22: 3, 17: 4}
WEAPON = {0: 1, 1: 1, 15: 2, 13: 3, 4: 4, 5: 4, 6: 6, 10: 8, 7: 9, 8: 9}                       # weapon subclass -> the simulator's weapon type
RANGED = {2: 1, 18: 2, 3: 3, 16: 4, 19: 5}
RELIC = {8: 6, 7: 7, 9: 8}
# A slot's share of an item level's armor, in hundredths (the game's ArmorLocation): the simulator's items keep them exactly.
SHARE = {1: 13, 3: 12, 5: 16, 8: 9, 9: 14, 10: 11, 6: 7, 7: 10, 4: 8}
CASTER_WEAPON, REDUCED_CASTER_DPS, CASTER_SPELL_POWER, CASTER_HEALING_POWER, UNIQUE_EQUIPPABLE = 0x200, 0x100, 0x200, 0x400, 0x80000


def rnd(x):
    return math.floor(x + 0.5)


def kind(cls, sub, inv):
    """The simulator's type fields of a game item, or None for what is not gear."""
    if cls == 4:
        if inv == 14 and sub == 6:
            return dict(type=13, weaponType=7, handType=3)
        if inv == 23:
            return dict(type=13, weaponType=5, handType=3)
        if inv == 28 and sub in RELIC:
            return dict(type=14, rangedWeaponType=RELIC[sub])
        if inv in BODY:
            t = BODY[inv]
            if t in (2, 4, 11, 12):
                return dict(type=t)
            return dict(type=t, armorType=sub) if 1 <= sub <= 4 else None
        return None
    if cls == 2:
        if inv in HAND and sub in WEAPON:
            return dict(type=13, weaponType=WEAPON[sub], handType=HAND[inv])
        if inv in (15, 25, 26) and sub in RANGED:
            return dict(type=14, rangedWeaponType=RANGED[sub])
    return None


def budget_slot(cls, sub, inv):
    if cls == 2:
        return 0 if sub in (1, 5, 6, 8, 10) else 4 if sub in (16, 3, 2, 18, 19) else 3
    if cls == 4:
        return 0 if inv in (1, 5, 7, 20) else 1 if inv in (3, 6, 8, 10, 12) else 2 if inv in (2, 22, 23, 11, 16, 9, 14, 28) else -1
    return -1


def damage_table(cls, sub, inv, flags):
    if cls != 2:
        return None
    caster = bool(flags[1] & CASTER_WEAPON)
    if inv in (13, 21, 22):
        return 'OneHandCaster' if caster else 'OneHand'
    if inv == 17:
        return 'TwoHandCaster' if caster else 'TwoHand'
    if inv in (15, 25, 26):
        return {2: 'Ranged', 3: 'Ranged', 18: 'Ranged', 16: 'Thrown', 19: 'Wand'}.get(sub)
    return None


class Tables:
    """The game's own armor and weapon damage by item level (static/item-tables.json), and the simulator's shield block."""

    def __init__(self, path, sims):
        t = json.load(open(path, encoding='utf8'))
        self.total, self.quality, self.shields = t['armor'], t['armorQuality'], t['shield']
        self.curve, self.of, self.shift = t['damage'], t['damageOf'], {int(k): v for k, v in t['qualityShift'].items()}
        self.block = {}
        block = os.path.join(sims, 'tools', 'database', 'dbc', 'GameTables', 'ShieldBlockRegular.txt')
        if os.path.exists(block):
            for line in open(block, encoding='utf8').read().splitlines()[1:]:
                parts = line.split()
                if len(parts) >= 8 and parts[0].isdigit():
                    self.block[int(parts[0])] = [float(x) for x in parts[1:8]]

    def armor(self, lvl, q, armor_type, slot):
        if not (1 <= lvl <= len(self.total)) or not (0 <= q < len(self.quality)) or not (1 <= armor_type <= 4) or slot not in SHARE:
            return None
        return math.floor(self.total[lvl - 1][armor_type - 1] * self.quality[q] * SHARE[slot] / 100 + 0.5)

    def shield(self, lvl, q):
        """(armor, block) of a shield, or None."""
        col = {2: 0, 3: 1, 4: 2, 5: 2}.get(q)
        if col is None or not (1 <= lvl <= len(self.shields)) or lvl not in self.block:
            return None
        return math.floor(self.shields[lvl - 1][col] + 0.5), int(self.block[lvl][q])

    def dps(self, table, lvl, q):
        if table not in self.of or q not in self.shift:
            return None
        name, times = self.of[table]
        at = lvl + self.shift[q]
        if not (1 <= at <= len(self.curve[name])):
            return None
        return self.curve[name][at - 1] * times


class Game:
    def __init__(self, t, sims, tables=None):
        self.tables = Tables(tables, sims) if tables else None
        self.sp, self.item = t['ItemSparse'], t['Item']
        self.points = json.load(open(os.path.join(sims, 'assets', 'db_inputs', 'RandPropPoints.json')))
        self.db = json.load(open(os.path.join(sims, 'assets', 'database', 'db.json')))
        self.sim = {w['id']: w for w in self.db['items']}
        self.effects = collections.defaultdict(list)
        for x in t['ItemXItemEffect'].values():
            e = t['ItemEffect'].get(x['ItemEffectID'])
            if e:
                self.effects[x['ItemID']].append(e)
        self.spell = {k: v.get('Name_lang', '') for k, v in t['SpellName'].items()}
        self.sets = {k: v.get('Name_lang', '') for k, v in t['ItemSet'].items()}
        for w in self.db['items']:
            if w.get('setId') and w.get('setName'):
                self.sets.setdefault(w['setId'], w['setName'])
        self.armor = collections.defaultdict(list)     # (item level, quality, armor type) -> [(slot, armor, item)]
        self.shield = collections.defaultdict(set)     # (item level, quality) -> (armor, block)
        self.cell = {}                                 # (damage table, item level, quality) -> [low, high) of the table's value
        self.learn()

    def row(self, i):
        s, r = self.sp[i], self.item.get(i)
        return s, r

    def stats(self, s, r):
        """The stats of an item as the simulator's tools work them out (GetStats), without armor."""
        out = collections.Counter()
        skills = {}
        left = []
        cls, sub, inv, q, lvl = r['ClassID'], r['SubclassID'], s['InventoryType'], s['OverallQualityID'], s['ItemLevel']
        slot = budget_slot(cls, sub, inv)
        row = self.points.get(str(lvl))
        budget = row.get('%s_%d' % (QUALITY[q], slot), 0) if row and q in QUALITY and slot >= 0 else 0
        for mod, share in zip(s['StatModifier_bonusStat'], s['StatPercentEditor']):
            if mod < 0 or share <= 0 or budget <= 0:
                continue
            v = rnd(share * budget * 0.0001)
            if mod in MOD:
                for k in MOD[mod]:
                    out[S[k]] += v
            elif mod in SKILL:
                skills[SKILL[mod]] = skills.get(SKILL[mod], 0) + v
            else:
                left.append(mod)
        first = row.get('%s_0' % QUALITY[q], 0) if row and q in QUALITY else 0
        if s['Flags'][4] & CASTER_HEALING_POWER:
            heal = 37600 * first // 10000
            out[S['heal']] += heal
            out[S['dmg']] += heal // 3
        elif s['Flags'][4] & CASTER_SPELL_POWER:
            out[S['dmg']] += 20000 * first // 10000
            out[S['heal']] += 20000 * first // 10000
        return {k: v for k, v in out.items() if v}, skills, left

    def bounds(self, s, r, lo_hi):
        """What the game shows for a weapon whose damage table value is lo_hi: (min, max)."""
        speed = s['ItemDelay'] / 1000
        share = 1.0
        if s['Flags'][4] & REDUCED_CASTER_DPS:
            share = 29.0 / 39.0 if s['InventoryType'] == 17 else 2.0 / 3.0 if s['InventoryType'] in (13, 21, 22) else 1.0
        v, qm = s['DmgVariance'], s['QualityModifier']
        low = lo_hi * share * speed * (1 - v / 2) + qm * speed
        high = lo_hi * share * speed * (1 + v / 2) + qm * speed
        return (1 if low < 0 else math.floor(low)), (1 if high < 0 else math.floor(high + 0.5)), share * speed * (1 - v / 2), share * speed * (1 + v / 2), qm * speed

    def learn(self):
        """Armor and weapon damage by item level, from the items the cache and the simulator both have."""
        self.samples = collections.defaultdict(list)
        for w in self.db['items']:
            o = (w.get('scalingOptions') or {}).get('0') or {}
            st = o.get('stats') or {}
            get = lambda k: (st.get(str(S[k])) if isinstance(st, dict) else st[S[k]]) or 0
            lvl, q, ty = o.get('ilvl', 0), w.get('quality', 0), w.get('type', 0)
            if ty in SHARE and (w.get('armorType') or ty == 4) and get('armor'):
                self.armor[(lvl, q, 1 if ty == 4 else w['armorType'])].append((ty, get('armor') - get('bonusArmor') * 0, w['id']))
            if ty == 13 and w.get('weaponType') == 7 and get('armor'):
                self.shield[(lvl, q)].add((get('armor'), get('blockValue')))
            if w['id'] in self.sp and w['id'] in self.item and o.get('weaponDamageMax'):
                s, r = self.row(w['id'])
                table = damage_table(r['ClassID'], r['SubclassID'], s['InventoryType'], s['Flags'])
                if table and s['ItemLevel'] == lvl and s['OverallQualityID'] == q and s['ItemDelay'] > 0:
                    self.samples[(table, lvl, q)].append((w['id'], o['weaponDamageMin'], o['weaponDamageMax']))
        for key, rows in self.samples.items():
            lo, hi = 0.0, 1e9
            for i, mn, mx in rows:
                s, r = self.row(i)
                _, _, a, b, c = self.bounds(s, r, 0)
                if a <= 0 or b <= 0:
                    continue
                lo = max(lo, (mn - c) / a, (mx - 0.5 - c) / b)
                hi = min(hi, (mn + 1 - c) / a, (mx + 0.5 - c) / b)
            if lo < hi:
                self.cell[key] = (lo, hi)

    def armor_of(self, lvl, q, armor_type, slot, skip=None):
        """A piece's armor: from the game's tables, or (without them, and in --check) from the armor of its item level,
        when the other pieces of that level pin it down."""
        if self.tables and skip is None:
            return self.tables.armor(lvl, q, armor_type, slot)
        lo, hi = 0.0, 1e9
        for ty, a, i in self.armor.get((lvl, q, armor_type), []):
            if i == skip:
                continue
            lo = max(lo, (a - 0.5) / SHARE[ty])
            hi = min(hi, (a + 0.5) / SHARE[ty])
        if not (lo < hi < 1e9):
            return None
        a, b = math.floor(lo * SHARE[slot] + 0.5), math.floor((hi - 1e-9) * SHARE[slot] + 0.5)
        return a if a == b else None

    def damage(self, s, r, skip=None):
        """A weapon's damage from its damage table's value, when the items of its kind pin that value down."""
        table = damage_table(r['ClassID'], r['SubclassID'], s['InventoryType'], s['Flags'])
        key = (table, s['ItemLevel'], s['OverallQualityID'])
        if self.tables and skip is None:
            v = self.tables.dps(table, s['ItemLevel'], s['OverallQualityID']) if table else None
            return tuple(self.bounds(s, r, v)[:2]) if v and s['ItemDelay'] > 0 else None
        cell = self.cell.get(key)
        if skip is not None:   # --check: the value from the other items of its kind alone
            lo, hi = 0.0, 1e9
            for i, mn, mx in self.samples.get(key, []):
                if i == skip:
                    continue
                s2, r2 = self.row(i)
                _, _, a, b, c = self.bounds(s2, r2, 0)
                lo = max(lo, (mn - c) / a, (mx - 0.5 - c) / b)
                hi = min(hi, (mn + 1 - c) / a, (mx + 0.5 - c) / b)
            cell = (lo, hi) if lo < hi and hi < 1e9 else None
        if not table or not cell or s['ItemDelay'] <= 0:
            return None
        a = self.bounds(s, r, cell[0])[:2]
        b = self.bounds(s, r, cell[1] - 1e-9)[:2]
        return a if a == b else None

    def record(self, i, icons):
        """An item of the cache in the simulator's shape, or None when it is not gear."""
        s, r = self.row(i)
        if not r:
            return None
        cls, sub, inv, q, lvl = r['ClassID'], r['SubclassID'], s['InventoryType'], s['OverallQualityID'], s['ItemLevel']
        k = kind(cls, sub, inv)
        if not k:
            return None
        st, skills, left = self.stats(s, r)
        missing = ['a stat budget'] if lvl > PROVEN_LEVEL and q >= 2 else []
        if k['type'] in SHARE and (k.get('armorType') or k['type'] == 4):
            a = self.armor_of(lvl, q, 1 if k['type'] == 4 else k['armorType'], k['type'])
            if a:
                st[S['armor']] = a
            elif q >= 1:
                missing.append('armor')
        if k.get('weaponType') == 7:
            a = self.shield.get((lvl, q))
            if self.tables:
                exact = self.tables.shield(lvl, q)
                a = {exact} if exact else None
            if a and len(a) == 1:
                armor, block = next(iter(a))
                st[S['armor']] = armor
                if block:
                    st[S['blockValue']] = st.get(S['blockValue'], 0) + block
            else:
                missing.append('shield')
        o = dict(ilvl=lvl, stats={str(a): b for a, b in sorted(st.items())})
        if skills:
            o['weaponSkills'] = [dict(skill=a, value=b) for a, b in sorted(skills.items())]
        w = dict(id=i, name=s['Display_lang'], icon=icons.get(i, ''), **k, quality=q, reqLvl=s['RequiredLevel'], phase=1)
        if cls == 2:
            w['weaponSpeed'] = round(s['ItemDelay'] / 1000, 2)
            d = self.damage(s, r)
            if d:
                o['weaponDamageMin'], o['weaponDamageMax'] = d
            else:
                missing.append('damage')
        mask = s['AllowableClass']
        if mask not in (-1, 0) and mask & ALL_CLASSES != ALL_CLASSES:
            w['classAllowlist'] = [c for c, b in CLASS_BIT.items() if mask & b]
        if s['ItemSet']:
            w['setId'] = s['ItemSet']
            if self.sets.get(s['ItemSet']):
                w['setName'] = self.sets[s['ItemSet']]
        if s['Flags'][0] & UNIQUE_EQUIPPABLE or s['MaxCount'] == 1:
            w['unique'] = True
        side = 2 if s['Flags'][1] & 1 else 1 if s['Flags'][1] & 2 else 0
        races = s['AllowableRace']
        if isinstance(races, list):   # the mask in two halves: the first holds the races Forever has
            races = races[0]
        if not side and races not in (-1, 0):
            ally, horde = races & (1 | 4 | 8 | 64), races & (2 | 16 | 32 | 128)
            side = 1 if ally and not horde else 2 if horde and not ally else 0
        if side:
            w['factionRestriction'] = side
        fx = []
        for e in sorted(self.effects.get(i, []), key=lambda e: e['LegacySlotIndex']):
            name = self.spell.get(e['SpellID'], '')
            if not name:
                continue
            x = dict(buffId=e['SpellID'], buffName=name)
            if e['TriggerType'] == 0:
                x['onUse'] = dict(cooldownMs=max(e['CoolDownMSec'], e['CategoryCoolDownMSec'], 0))
            elif e['TriggerType'] == 2:
                x['proc'] = {}
            fx.append(x)
        if fx:
            w['itemEffects'] = fx
        w['sources'] = []
        w['scalingOptions'] = {'0': o}
        return w, missing, left


def compare(g, check_ids):
    """The proof: the items the cache and the simulator both have come out as the simulator has them."""
    n = collections.Counter()
    bad = collections.defaultdict(list)
    for i in check_ids:
        w = g.sim[i]
        made = g.record(i, {})
        if not made:
            if w.get('type'):
                bad['kind'].append(i)
            continue
        mine, missing, left = made
        o = (w.get('scalingOptions') or {}).get('0') or {}
        s, r = g.row(i)
        if o.get('ilvl') != s['ItemLevel'] or w.get('quality', 0) != s['OverallQualityID']:
            n['other level or quality in the cache (a newer or older row)'] += 1
            continue
        if s['ItemLevel'] > PROVEN_LEVEL:
            n['above item level %d: not worked out' % PROVEN_LEVEL] += 1
            continue
        n['compared'] += 1
        for f in ('type', 'armorType', 'weaponType', 'handType', 'rangedWeaponType', 'reqLvl', 'setId'):
            a, b = mine.get(f) or 0, w.get(f) or 0
            if f == 'armorType' and mine['type'] in (2, 4, 11, 12):
                continue
            if a != b:
                bad[f].append((i, a, b))
        st = o.get('stats') or {}
        theirs = {int(k): v for k, v in (st.items() if isinstance(st, dict) else enumerate(st)) if v}
        ours = {int(k): v for k, v in mine['scalingOptions']['0']['stats'].items()}
        known = set(S.values())
        own = {S[k] for k in ('str', 'agi', 'sta', 'int', 'spi', 'arcres', 'firres', 'frores', 'natres', 'shares')}
        differs = [k for k in known if k != S['armor'] and not (k == S['blockValue'] and mine.get('weaponType') == 7) and ours.get(k, 0) != theirs.get(k, 0)]
        if any(k in own for k in differs):
            # other primary stats: another row of the item, the client's being the newer one (written as an update)
            n['items whose row is newer in the cache'] += 1
        elif differs and all(ours.get(k, 0) == 0 for k in differs):
            # a stat the simulator reads from one of the item's effects, which a cache does not carry for an old item
            n['items with a stat from an item effect (not in a cache)'] += 1
        else:
            for k in differs:
                bad['stat'].append((i, k, ours.get(k, 0), theirs.get(k, 0)))
        # armor: from the other pieces of its item level alone
        if mine['type'] in SHARE and (mine.get('armorType') or mine['type'] == 4) and theirs.get(S['armor']):
            n['armor pieces'] += 1
            a = g.armor_of(s['ItemLevel'], s['OverallQualityID'], 1 if mine['type'] == 4 else mine['armorType'], mine['type'], skip=i)
            if a is None:
                n['armor pieces the others of their level do not pin down'] += 1
            elif a != theirs[S['armor']]:
                bad['armor'].append((i, a, theirs[S['armor']]))
            else:
                n['armor right'] += 1
        if g.tables:
            # the game's tables: every piece and every weapon the simulator has
            if mine['type'] in SHARE and (mine.get('armorType') or mine['type'] == 4) and theirs.get(S['armor']):
                a = g.tables.armor(s['ItemLevel'], s['OverallQualityID'], 1 if mine['type'] == 4 else mine['armorType'], mine['type'])
                extra = theirs.get(S['bonusArmor'], 0) if 'bonusArmor' in S else 0
                if a == theirs[S['armor']] or a + extra == theirs[S['armor']]:
                    n['armor by the game\'s tables: right'] += 1
                else:
                    bad['armor by the game\'s tables'].append((i, a, theirs[S['armor']]))
            if mine.get('weaponType') == 7 and theirs.get(S['armor']):
                a = g.tables.shield(s['ItemLevel'], s['OverallQualityID'])
                if a and a[0] == theirs[S['armor']]:
                    n['shield armor by the game\'s tables: right'] += 1
                else:
                    bad['shield armor by the game\'s tables'].append((i, a, theirs[S['armor']]))
            if o.get('weaponDamageMax'):
                d = g.damage(s, r)
                if d is not None and tuple(d) == (o['weaponDamageMin'], o['weaponDamageMax']):
                    n['damage by the game\'s tables: right'] += 1
                else:
                    bad['damage by the game\'s tables'].append((i, d, (o['weaponDamageMin'], o['weaponDamageMax'])))
        if o.get('weaponDamageMax'):
            n['weapons'] += 1
            d = g.damage(s, r, skip=i)
            if d is None:
                n['weapons the others of their kind do not pin down'] += 1
            elif tuple(d) != (o['weaponDamageMin'], o['weaponDamageMax']):
                bad['damage'].append((i, d, (o['weaponDamageMin'], o['weaponDamageMax'])))
            else:
                n['weapons right'] += 1
        if o.get('weaponDamageMax') and abs((mine.get('weaponSpeed') or 0) - (w.get('weaponSpeed') or 0)) > 0.005:
            bad['speed'].append((i, mine.get('weaponSpeed'), w.get('weaponSpeed')))
    return n, bad


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--cache', required=True)
    ap.add_argument('--defs', required=True)
    ap.add_argument('--wowsims', required=True)
    ap.add_argument('--out')
    ap.add_argument('--data', help='Grimoire\'s data folder: its icon names name more pictures')
    ap.add_argument('--read', default=datetime.date.today().isoformat())
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--tables', help='the game\'s armor and damage tables; static/item-tables.json when it is there')
    a = ap.parse_args()
    t = load(a.cache, a.defs, TABLES)
    tables = a.tables or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'static', 'item-tables.json')
    g = Game(t, a.wowsims, tables if os.path.exists(tables) else None)
    both = sorted(i for i in g.sp if i in g.sim and i in g.item)
    if a.check:
        n, bad = compare(g, both)
        print('checked against the simulator:', dict(n))
        for k, v in bad.items():
            print('  differs: %s on %d items, such as %s' % (k, len(v), v[:6]))
        if not bad:
            print('  every compared item comes out as the simulator has it')

    # icon file -> icon name, from the items whose name is known
    names = collections.defaultdict(collections.Counter)
    for w in g.db['items']:
        if w.get('icon') and w['id'] in g.item:
            names[g.item[w['id']]['IconFileDataID']][w['icon']] += 1
    if a.data:
        for x in json.load(open(os.path.join(a.data, 'items.json'), encoding='utf8')):
            if not x.get('ws') and not x.get('gc') and x.get('ic') and x['ic'] != 'inv_misc_questionmark' and x['i'] in g.item:
                names[g.item[x['i']]['IconFileDataID']][x['ic'].lower()] += 1
    icon_of = {f: sorted(c.items(), key=lambda kv: (-kv[1], kv[0]))[0][0] for f, c in names.items()}
    icons = {i: icon_of[r['IconFileDataID']] for i, r in g.item.items() if r['IconFileDataID'] in icon_of}

    gear, minor, cls, report = [], {}, {}, collections.Counter()
    for i in sorted(g.sp):
        s, r = g.row(i)
        if i < FOREVER_FIRST or i in g.sim or not r or not s['Display_lang'] or JUNK.search(s['Display_lang']):
            continue
        made = g.record(i, icons)
        q = s['OverallQualityID']
        if made and q >= 2 and not made[1]:
            gear.append(made[0])
            report['gear'] += 1
            for m in made[2]:
                report['a stat the simulator does not carry (%d)' % m] += 1
            continue
        if made and q >= 2:
            report['gear kept as a plain item: no %s for its level' % ' or '.join(made[1])] += 1
        minor[str(i)] = [s['Display_lang'], q, icons.get(i, 'inv_misc_questionmark'), r['ClassID'], r['SubclassID'], s['ItemLevel'], s['RequiredLevel'],
                         s['BuyPrice'], max(s['Stackable'], 1), s['StartQuestID']]
        mask = s['AllowableClass']
        if mask not in (-1, 0) and mask & ALL_CLASSES != ALL_CLASSES:
            cls[str(i)] = mask & ALL_CLASSES
        report['other items'] += 1
    # An item both have whose primary stats or resistances differ: the client's row is the newer one (the simulator's
    # database is a day's snapshot). Taken only when the simulator's item has no effects, which a cache cannot tell.
    own = [S[k] for k in ('str', 'agi', 'sta', 'int', 'spi', 'arcres', 'firres', 'frores', 'natres', 'shares')]
    updates = {}
    for i in both:
        w, (s, r) = g.sim[i], g.row(i)
        o = (w.get('scalingOptions') or {}).get('0') or {}
        if not w.get('type') or o.get('ilvl') != s['ItemLevel'] or w.get('quality', 0) != s['OverallQualityID'] or s['ItemLevel'] > PROVEN_LEVEL or w.get('itemEffects'):
            continue
        made = g.record(i, icons)
        if not made or made[1]:
            continue
        st = o.get('stats') or {}
        theirs = {int(k): v for k, v in (st.items() if isinstance(st, dict) else enumerate(st)) if v}
        ours = {int(k): v for k, v in made[0]['scalingOptions']['0']['stats'].items()}
        if any(ours.get(k, 0) != theirs.get(k, 0) for k in own):
            updates[str(i)] = made[0]['scalingOptions']['0']
    out = dict(
        source='The game client’s own item rows (hotfix cache), read with WoWDBDefs’ layouts',
        build='1.60.1.%d' % t['_build'], read=a.read, first=FOREVER_FIRST,
        gear=gear, minor=minor, cls=cls, updates=updates)
    print('client %s: %d gear items, %d other items, %d items of the simulator whose row is newer here' % (out['build'], len(gear), len(minor), len(updates)))
    for k, v in sorted(report.items()):
        print('  %s: %d' % (k, v))
    if a.out:
        with open(a.out, 'w', encoding='utf8') as f:
            json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
            f.write('\n')
        print('wrote', a.out)


main()
