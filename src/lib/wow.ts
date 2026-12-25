/** Game conventions shared by server and client: names, colors and conversions. */

export const QUALITY = ['Poor', 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Artifact'] as const;
export const QUALITY_COLOR = ['#9d9d9d', '#ffffff', '#1eff00', '#2b8cff', '#b45cf7', '#ff8a1f', '#e6cc80'];

export const CLASS_COLOR: Record<string, string> = {
  warrior: '#C69B6D',
  paladin: '#F48CBA',
  hunter: '#AAD372',
  rogue: '#FFF468',
  priest: '#FFFFFF',
  shaman: '#2B8CFF',
  mage: '#3FC7EB',
  warlock: '#8788EE',
  druid: '#FF7C0A',
};

export const CLASS_IDS: Record<string, number> = { warrior: 1, paladin: 2, hunter: 3, rogue: 4, priest: 5, shaman: 7, mage: 8, warlock: 9, druid: 11 };
export const CLASS_BY_ID: Record<number, string> = Object.fromEntries(Object.entries(CLASS_IDS).map(([k, v]) => [v, k]));
export const CLASS_NAMES: Record<string, string> = {
  warrior: 'Warrior',
  paladin: 'Paladin',
  hunter: 'Hunter',
  rogue: 'Rogue',
  priest: 'Priest',
  shaman: 'Shaman',
  mage: 'Mage',
  warlock: 'Warlock',
  druid: 'Druid',
};
export const CLASS_ORDER = ['warrior', 'paladin', 'hunter', 'rogue', 'priest', 'shaman', 'mage', 'warlock', 'druid'];

/** Class restriction masks on items use bit (classId - 1). */
export function classesFromMask(mask: number | undefined): string[] {
  if (!mask) return [];
  return CLASS_ORDER.filter((c) => mask & (1 << (CLASS_IDS[c] - 1)));
}

export const SLOT: Record<number, string> = {
  0: 'Non-equippable',
  1: 'Head',
  2: 'Neck',
  3: 'Shoulder',
  4: 'Shirt',
  5: 'Chest',
  6: 'Waist',
  7: 'Legs',
  8: 'Feet',
  9: 'Wrist',
  10: 'Hands',
  11: 'Finger',
  12: 'Trinket',
  13: 'One-Hand',
  14: 'Off Hand',
  15: 'Ranged',
  16: 'Back',
  17: 'Two-Hand',
  18: 'Bag',
  19: 'Tabard',
  20: 'Chest',
  21: 'Main Hand',
  22: 'Off Hand',
  23: 'Held In Off-hand',
  24: 'Ammo',
  25: 'Thrown',
  26: 'Ranged',
  28: 'Relic',
};

/** Slot filters in the item database, in paper-doll order. */
export const SLOT_FILTERS: { key: string; label: string; slots: number[] }[] = [
  { key: 'head', label: 'Head', slots: [1] },
  { key: 'neck', label: 'Neck', slots: [2] },
  { key: 'shoulder', label: 'Shoulder', slots: [3] },
  { key: 'back', label: 'Back', slots: [16] },
  { key: 'chest', label: 'Chest', slots: [5, 20] },
  { key: 'wrist', label: 'Wrist', slots: [9] },
  { key: 'hands', label: 'Hands', slots: [10] },
  { key: 'waist', label: 'Waist', slots: [6] },
  { key: 'legs', label: 'Legs', slots: [7] },
  { key: 'feet', label: 'Feet', slots: [8] },
  { key: 'finger', label: 'Finger', slots: [11] },
  { key: 'trinket', label: 'Trinket', slots: [12] },
  { key: 'one-hand', label: 'One-Hand', slots: [13, 21] },
  { key: 'two-hand', label: 'Two-Hand', slots: [17] },
  { key: 'off-hand', label: 'Off Hand', slots: [14, 22, 23] },
  { key: 'ranged', label: 'Ranged', slots: [15, 25, 26, 28] },
];

export const ARMOR_SUBCLASS: Record<number, string> = {
  [-2]: 'Jewelry',
  0: 'Miscellaneous',
  1: 'Cloth',
  2: 'Leather',
  3: 'Mail',
  4: 'Plate',
  6: 'Shield',
  7: 'Libram',
  8: 'Idol',
  9: 'Totem',
};

export const WEAPON_SUBCLASS: Record<number, string> = {
  0: 'Axe',
  1: 'Axe',
  2: 'Bow',
  3: 'Gun',
  4: 'Mace',
  5: 'Mace',
  6: 'Polearm',
  7: 'Sword',
  8: 'Sword',
  10: 'Staff',
  13: 'Fist Weapon',
  14: 'Miscellaneous',
  15: 'Dagger',
  16: 'Thrown',
  18: 'Crossbow',
  19: 'Wand',
  20: 'Fishing Pole',
};

/** Proficiency names as they appear in the class data, per weapon subclass. */
export const WEAPON_PROFICIENCY: Record<number, string> = {
  0: 'One-Handed Axes',
  1: 'Two-Handed Axes',
  2: 'Bows',
  3: 'Guns',
  4: 'One-Handed Maces',
  5: 'Two-Handed Maces',
  6: 'Polearms',
  7: 'One-Handed Swords',
  8: 'Two-Handed Swords',
  10: 'Staves',
  13: 'Fist Weapons',
  15: 'Daggers',
  16: 'Thrown',
  18: 'Crossbows',
  19: 'Wands',
};

export const DAMAGE_TYPE = ['Physical', 'Holy', 'Fire', 'Nature', 'Frost', 'Shadow', 'Arcane'];

export const SOURCE: Record<number, string> = {
  1: 'Crafted',
  2: 'Drop',
  3: 'PvP',
  4: 'Quest',
  5: 'Vendor',
  6: 'Trainer',
  7: 'Discovery',
  8: 'Redemption',
  9: 'Talent',
  10: 'Starter',
  11: 'Event',
  12: 'Achievement',
};

export const PROFESSION: Record<number, string> = {
  164: 'Blacksmithing',
  165: 'Leatherworking',
  171: 'Alchemy',
  182: 'Herbalism',
  185: 'Cooking',
  186: 'Mining',
  197: 'Tailoring',
  202: 'Engineering',
  333: 'Enchanting',
  356: 'Fishing',
  393: 'Skinning',
  129: 'First Aid',
  755: 'Jewelcrafting',
};

export const REP_LEVEL = ['Hated', 'Hostile', 'Unfriendly', 'Neutral', 'Friendly', 'Honored', 'Revered', 'Exalted'];

export const TERRITORY = ['Alliance', 'Horde', 'Contested', 'Sanctuary', 'PvP'];

/** Item stats: key in the data, label, and how the game prints it. */
export const STATS: { key: string; label: string; short: string; kind: 'primary' | 'secondary' | 'resist' | 'defense' }[] = [
  { key: 'sta', label: 'Stamina', short: 'Sta', kind: 'primary' },
  { key: 'str', label: 'Strength', short: 'Str', kind: 'primary' },
  { key: 'agi', label: 'Agility', short: 'Agi', kind: 'primary' },
  { key: 'int', label: 'Intellect', short: 'Int', kind: 'primary' },
  { key: 'spi', label: 'Spirit', short: 'Spi', kind: 'primary' },
  { key: 'atkpwr', label: 'Attack Power', short: 'AP', kind: 'secondary' },
  { key: 'rgdatkpwr', label: 'Ranged Attack Power', short: 'RAP', kind: 'secondary' },
  { key: 'feratkpwr', label: 'Attack Power in Feral forms', short: 'Feral AP', kind: 'secondary' },
  { key: 'splpwr', label: 'Spell Power', short: 'SP', kind: 'secondary' },
  { key: 'splheal', label: 'Healing', short: 'Heal', kind: 'secondary' },
  { key: 'spldmg', label: 'Spell Damage', short: 'Spell Dmg', kind: 'secondary' },
  { key: 'shasplpwr', label: 'Shadow Spell Power', short: 'Shadow SP', kind: 'secondary' },
  { key: 'firsplpwr', label: 'Fire Spell Power', short: 'Fire SP', kind: 'secondary' },
  { key: 'frosplpwr', label: 'Frost Spell Power', short: 'Frost SP', kind: 'secondary' },
  { key: 'arcsplpwr', label: 'Arcane Spell Power', short: 'Arcane SP', kind: 'secondary' },
  { key: 'holsplpwr', label: 'Holy Spell Power', short: 'Holy SP', kind: 'secondary' },
  { key: 'natsplpwr', label: 'Nature Spell Power', short: 'Nature SP', kind: 'secondary' },
  { key: 'critstrkrtng', label: 'Critical Strike Rating', short: 'Crit', kind: 'secondary' },
  { key: 'hitrtng', label: 'Hit Rating', short: 'Hit', kind: 'secondary' },
  { key: 'hastertng', label: 'Haste Rating', short: 'Haste', kind: 'secondary' },
  { key: 'exprtng', label: 'Expertise Rating', short: 'Exp', kind: 'secondary' },
  { key: 'armorpenrtng', label: 'Armor Penetration Rating', short: 'ArP', kind: 'secondary' },
  { key: 'splpen', label: 'Spell Penetration', short: 'Pen', kind: 'secondary' },
  { key: 'splcritstrkpct', label: 'Spell Critical Strike %', short: 'Spell Crit %', kind: 'secondary' },
  { key: 'manargn', label: 'Mana per 5 sec', short: 'MP5', kind: 'secondary' },
  { key: 'healthrgn', label: 'Health per 5 sec', short: 'HP5', kind: 'secondary' },
  { key: 'defrtng', label: 'Defense Rating', short: 'Def', kind: 'defense' },
  { key: 'dodgertng', label: 'Dodge Rating', short: 'Dodge', kind: 'defense' },
  { key: 'parryrtng', label: 'Parry Rating', short: 'Parry', kind: 'defense' },
  { key: 'blockrtng', label: 'Block Rating', short: 'Block', kind: 'defense' },
  { key: 'blockamount', label: 'Block Value', short: 'Block Val', kind: 'defense' },
  { key: 'armorbonus', label: 'Bonus Armor', short: 'Armor+', kind: 'defense' },
  { key: 'resipct', label: 'Resilience %', short: 'Resil', kind: 'defense' },
  { key: 'arcres', label: 'Arcane Resistance', short: 'Arc Res', kind: 'resist' },
  { key: 'firres', label: 'Fire Resistance', short: 'Fire Res', kind: 'resist' },
  { key: 'frores', label: 'Frost Resistance', short: 'Frost Res', kind: 'resist' },
  { key: 'natres', label: 'Nature Resistance', short: 'Nat Res', kind: 'resist' },
  { key: 'shares', label: 'Shadow Resistance', short: 'Shadow Res', kind: 'resist' },
  { key: 'holres', label: 'Holy Resistance', short: 'Holy Res', kind: 'resist' },
];
export const STAT_LABEL: Record<string, string> = Object.fromEntries(STATS.map((s) => [s.key, s.label]));
export const STAT_SHORT: Record<string, string> = Object.fromEntries(STATS.map((s) => [s.key, s.short]));

/** Primary stats print as "+18 Strength" in white; the rest are green "Equip:" lines in the game. */
export const WHITE_STATS = new Set(['sta', 'str', 'agi', 'int', 'spi', 'arcres', 'firres', 'frores', 'natres', 'shares', 'holres']);

export function formatMoney(copper: number): { g: number; s: number; c: number } {
  const g = Math.floor(copper / 10000);
  const s = Math.floor((copper % 10000) / 100);
  const c = copper % 100;
  return { g, s, c };
}

export const ROLE_LABEL: Record<string, string> = { tank: 'Tank', healer: 'Healer', melee: 'Melee DPS', ranged: 'Ranged DPS' };

/**
 * Icons Blizzard's icon server does not have (Forever's own art): their pictures are kept on this site, in
 * public/img/icons, as Wowhead hosts the game's icons. scripts/site/own-icons.mjs writes the list between the two marks.
 */
// own-icons:start
export const OWN_ICONS: ReadonlySet<string> = new Set([
  'ability_warlock_incubus',
  'graywardensabermount_7967614',
  'inv_12_tailoring_reagent_bag_violet_reagent_bag',
  'inv_ability_poison_missile',
  'inv_ability_poison_orb',
  'inv_axe_1h_raidbarrowc60_d_01',
  'inv_axe_1h_raidhyjalc60_d_01',
  'inv_axe_2h_raidbarrowc60_d_01',
  'inv_axe_2h_raidhyjalc60_d_01',
  'inv_belt_cloth_raidmagehyjalc60_d_01',
  'inv_belt_cloth_raidpriesthyjalc60_d_01',
  'inv_belt_cloth_skybornec60_b_01',
  'inv_belt_leather_raiddruidhyjalc60_d_01',
  'inv_belt_leather_raidroguehyjalc60_d_01',
  'inv_belt_leather_skybornec60_b_01',
  'inv_belt_leather_skybornec60_b_02',
  'inv_belt_mail_raidhunterhyjalc60_d_01',
  'inv_belt_mail_raidshamanhyjalc60_d_01',
  'inv_belt_mail_skybornec60_b_01',
  'inv_belt_plate_raidpaladinhyjalc60_d_01',
  'inv_belt_plate_raidwarriorhyjalc60_d_01',
  'inv_boot_cloth_raidmagehyjalc60_d_01',
  'inv_boot_cloth_raidpriesthyjalc60_d_01',
  'inv_boot_cloth_raidwarlockhyjalc60_d_01',
  'inv_boot_cloth_skybornec60_b_01',
  'inv_boot_leather_raiddruidhyjalc60_d_01',
  'inv_boot_leather_raidroguehyjalc60_d_01',
  'inv_boot_leather_skybornec60_b_01',
  'inv_boot_leather_skybornec60_b_02',
  'inv_boot_mail_raidhunterhyjalc60_d_01',
  'inv_boot_mail_raidshamanhyjalc60_d_01',
  'inv_boot_mail_skybornec60_b_01',
  'inv_boot_plate_raidpaladinhyjalc60_d_01',
  'inv_boot_plate_raidwarriorhyjalc60_d_01',
  'inv_bow_1h_raidbarrowc60_d_01',
  'inv_bow_1h_raidhyjalc60_d_01',
  'inv_bow_2h_skybornec60_b_01',
  'inv_bracer_cloth_raidmagehyjalc60_d_01',
  'inv_bracer_cloth_raidpriesthyjalc60_d_01',
  'inv_bracer_cloth_raidwarlockhyjalc60_d_01',
  'inv_bracer_cloth_skybornec60_b_01',
  'inv_bracer_leather_raiddruidhyjalc60_d_01',
  'inv_bracer_leather_raidroguehyjalc60_d_01',
  'inv_bracer_leather_skybornec60_b_01',
  'inv_bracer_leather_skybornec60_b_02',
  'inv_bracer_mail_raidhunterhyjalc60_d_01',
  'inv_bracer_mail_raidshamanhyjalc60_d_01',
  'inv_bracer_mail_skybornec60_b_01',
  'inv_bracer_plate_raidpaladinhyjalc60_d_01',
  'inv_bracer_plate_raidwarriorhyjalc60_d_01',
  'inv_camelot_camping_welcomingcampfire',
  'inv_cape_cloth_raidmagehyjalc60_d_01',
  'inv_cape_cloth_raidpriesthyjalc60_d_01',
  'inv_cape_cloth_raidwarlockhyjalc60_d_01',
  'inv_cape_leather_raiddruidhyjalc60_d_01',
  'inv_cape_leather_raidroguehyjalc60_d_01',
  'inv_cape_leather_skybornec60_b_01',
  'inv_cape_mail_raidhunterhyjalc60_d_01',
  'inv_cape_mail_raidshamanhyjalc60_d_01',
  'inv_cape_plate_raidpaladinhyjalc60_d_01',
  'inv_cape_plate_raidwarriorhyjalc60_d_01',
  'inv_chest_armor_skybornec60_a_01',
  'inv_chest_armor_skybornec60_a_02',
  'inv_chest_cloth_raidmagehyjalc60_d_01',
  'inv_chest_cloth_raidwarlockhyjalc60_d_01',
  'inv_chest_leather_skybornec60_b_01',
  'inv_chest_leather_skybornec60_b_02',
  'inv_chest_mail_raidhunterhyjalc60_d_01',
  'inv_chest_mail_raidshamanhyjalc60_d_01',
  'inv_chest_mail_skybornec60_b_01',
  'inv_chest_plate_raidpaladinhyjalc60_d_01',
  'inv_chest_plate_raidwarriorhyjalc60_d_01',
  'inv_craneskyborne_c60_green',
  'inv_craneskybornemount_c60_blue',
  'inv_craneskybornemount_c60_gray',
  'inv_craneskybornemount_c60_white',
  'inv_craneskyborneswiftmount_c60_blue',
  'inv_craneskyborneswiftmount_c60_gray',
  'inv_craneskyborneswiftmount_c60_white',
  'inv_dragonhawk2_cyan',
  'inv_glove_cloth_raidmagehyjalc60_d_01',
  'inv_glove_cloth_raidpriesthyjalc60_d_01',
  'inv_glove_cloth_raidwarlockhyjalc60_d_01',
  'inv_glove_cloth_skybornec60_b_01',
  'inv_glove_leather_raiddruidhyjalc60_d_01',
  'inv_glove_leather_raidroguehyjalc60_d_01',
  'inv_glove_leather_skybornec60_b_01',
  'inv_glove_leather_skybornec60_b_02',
  'inv_glove_mail_raidhunterhyjalc60_d_01',
  'inv_glove_mail_raidshamanhyjalc60_d_01',
  'inv_glove_mail_skybornec60_b_01',
  'inv_glove_plate_raidpaladinhyjalc60_d_01',
  'inv_glove_plate_raidwarriorhyjalc60_d_01',
  'inv_hand_1h_raidbarrowc60_d_01',
  'inv_hand_1h_raidhyjalc60_d_01',
  'inv_helm_armor_buckledhat_b_01_blue',
  'inv_helm_armor_buckledhat_b_01_brown',
  'inv_helm_armor_wildkingc60_d_01',
  'inv_helm_cloth_raidmagehyjalc60_d_01',
  'inv_helm_cloth_raidpriesthyjalc60_d_01',
  'inv_helm_cloth_raidwarlockhyjalc60_d_01',
  'inv_helm_leather_raiddruidhyjalc60_d_01',
  'inv_helm_leather_raidroguehyjalc60_d_01',
  'inv_helm_leather_skybornec60_b_01',
  'inv_helm_mail_raidhunterhyjalc60_d_01',
  'inv_helm_mail_raidshamanhyjalc60_d_01',
  'inv_helm_mail_skybornec60_b_01',
  'inv_helm_plate_raidpaladinhyjalc60_d_01',
  'inv_helm_plate_raidwarriorhyjalc60_d_01',
  'inv_knife_1h_raidbarrowc60_d_01',
  'inv_knife_1h_raidhyjalc60_d_01',
  'inv_knife_1h_skybornec60_b_01',
  'inv_mace_1h_raidhyjalc60_d_01',
  'inv_mace_2h_raidbarrowc60_d_01',
  'inv_mace_2h_raidhyjalc60_d_01',
  'inv_magicalowlbearbaby_black',
  'inv_misc_food_meat_raw_08_color03',
  'inv_pant_armor_skybornec60_d_01',
  'inv_pant_cloth_raidmagehyjalc60_d_01',
  'inv_pant_cloth_raidpriesthyjalc60_d_01',
  'inv_pant_cloth_raidwarlockhyjalc60_d_01',
  'inv_pant_cloth_skybornec60_b_01',
  'inv_pant_leather_raiddruidhyjalc60_d_01',
  'inv_pant_leather_raidroguehyjalc60_d_01',
  'inv_pant_leather_skybornec60_b_01',
  'inv_pant_leather_skybornec60_b_02',
  'inv_pant_mail_raidhunterhyjalc60_d_01',
  'inv_pant_mail_raidshamanhyjalc60_d_01',
  'inv_pant_mail_skybornec60_b_01',
  'inv_pant_plate_raidpaladinhyjalc60_d_01',
  'inv_pant_plate_raidwarriorhyjalc60_d_01',
  'inv_polearm_2h_raidbarrowc60_d_01',
  'inv_polearm_2h_raidhyjalc60_d_01',
  'inv_robe_cloth_raidpriesthyjalc60_d_01',
  'inv_robe_leather_raiddruidhyjalc60_d_01',
  'inv_robe_leather_raidroguehyjalc60_d_01',
  'inv_shield_1h_raidbarrowc60_d_01',
  'inv_shield_1h_raidhyjalc60_d_01',
  'inv_shield_1h_skybornec60_b_01',
  'inv_shoulder_cloth_raidmagehyjalc60_d_01',
  'inv_shoulder_cloth_raidwarlockhyjalc60_d_01',
  'inv_shoulder_l_mail_raidhunterhyjalc60_d_01',
  'inv_shoulder_leather_raiddruidhyjalc60_d_01',
  'inv_shoulder_leather_raidroguehyjalc60_d_01',
  'inv_shoulder_mail_raidshamanhyjalc60_d_01',
  'inv_shoulder_plate_raidpaladinhyjalc60_d_01',
  'inv_shoulder_plate_raidwarriorhyjalc60_d_01',
  'inv_shoulder_r_cloth_raidpriesthyjalc60_d_01',
  'inv_skinning_sunlesscarapace2',
  'inv_staff_2h_raidbarrowc60_d_01',
  'inv_staff_2h_raidhyjalc60_d_01',
  'inv_staff_2h_skybornec60_b_01',
  'inv_sword_1h_raidbarrowc60_d_01',
  'inv_sword_1h_raidhyjalc60_d_01',
  'inv_sword_1h_skybornec60_b_01',
  'inv_sword_2h_raidbarrowc60_d_01',
  'inv_sword_2h_raidhyjalc60_d_01',
  'inv_wand_1h_raidbarrowc60_d_01',
  'inv_wand_1h_raidhyjalc60_d_01',
  'trade_archaeology_carved-wildhammer-gryphon-figurine',
  'trade_archaeology_insect-in-amber',
  'trade_archaeology_pendant-of-the-aqir',
]);
// own-icons:end

/** Game icons come from Blizzard's own icon server, at 18, 36 or 56 pixels. */
export const ICON_BASE = 'https://render.worldofwarcraft.com/us/icons';
const ICON_PX = { small: 18, medium: 36, large: 56 } as const;
/** A picture kept on this site: the game's own file, for an item whose picture has no name yet (Blizzard's server knows them by name). */
const OWN_PICTURE = /^fdid_(\d+)$/;
export function iconUrl(name: string | undefined | null, size: 'small' | 'medium' | 'large' = 'large') {
  const own = OWN_PICTURE.exec(name ?? '');
  if (own) return `/img/items/${own[1]}.webp`;
  const key = (name || 'inv_misc_questionmark').toLowerCase();
  // Forever's own art is not on Blizzard's server: this site keeps those pictures (one size, 56 pixels).
  if (OWN_ICONS.has(key)) return `/img/icons/${key}.jpg`;
  return `${ICON_BASE}/${ICON_PX[size]}/${key}.jpg`;
}

/** Level 60 talent points: one per level from 10. */
export const MAX_TALENT_POINTS = 51;
export const FIRST_TALENT_LEVEL = 10;
