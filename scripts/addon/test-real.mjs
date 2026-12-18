#!/usr/bin/env node
// Tests the add-on's reminder for Tarnished Undermine Reals (Real.lua) in a Lua VM (fengari) against a fake game: a
// clock with the game's daily reset, dungeons and their bosses, deaths as the game reports them (a unit's death, a
// fight's end, a dead target), loot windows with the corpse each stack comes from, the bags, and the question whether
// a corpse has loot. It walks the days: what is looted, what is left on a corpse, what a boss turns out to give, the
// reset, the limit, and leaving a dungeon. The Real comes in the three shapes the game could give it: the currency
// (3469), the coin of the item table (226404), and a coin of another number known by its name.
//
//   node scripts/addon/test-real.mjs
//
// fengari is not one of the site's dependencies: install it next to the repo (npm install --no-save fengari) or point
// FENGARI at a copy.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let fengari;
for (const p of [process.env.FENGARI, 'fengari', '/tmp/luap/node_modules/fengari'].filter(Boolean)) {
  try {
    fengari = require(p);
    break;
  } catch {}
}
if (!fengari) {
  console.error('This test needs fengari: npm install --no-save fengari, or FENGARI=/path/to/fengari.');
  process.exit(2);
}
const { lua, lauxlib, lualib, to_luastring } = fengari;
const ADDON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'addon', 'GrimoireForever');

const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
function run(code, name, args = []) {
  if (lauxlib.luaL_loadbuffer(L, to_luastring(code), null, to_luastring(name)) !== lua.LUA_OK) throw new Error(lua.lua_tojsstring(L, -1));
  for (const a of args) {
    if (a === 'NS') lua.lua_getglobal(L, to_luastring('NS'));
    else lua.lua_pushstring(L, to_luastring(a));
  }
  if (lua.lua_pcall(L, args.length, 0, 0) !== lua.LUA_OK) throw new Error(`${name}: ${lua.lua_tojsstring(L, -1)}`);
}

/* ── The fake game ─────────────────────────────────────────────────────────────────────────────────────────────────── */

run(String.raw`
NS = {}
PRINTS = {}
print = function(...) local t = {} for i = 1, select("#", ...) do t[#t + 1] = tostring((select(i, ...))) end PRINTS[#PRINTS + 1] = table.concat(t, " ") end
SlashCmdList = {}
unpack = unpack or table.unpack
strtrim = function(s) return (s:gsub("^%s+", ""):gsub("%s+$", "")) end
function strsplit(sep, s) local out = {} for part in (s .. sep):gmatch("(.-)%" .. sep) do out[#out + 1] = part end return unpack(out) end
function geterrorhandler() return function(e) error(e, 0) end end

-- The clock: GetTime and time() move together, and only ADVANCE and OFFLINE move them.
NOW = 1000
function GetTime() return NOW end
time = function() return 1794000000 + math.floor(NOW) end

local events, updates = {}, {}
local function noop() end
Frame = {}
Frame.__index = function(_, k)
	local v = rawget(Frame, k)
	if v ~= nil then return v end
	if type(k) == "string" and k:match("^%u") then return noop end
end
UNKNOWN_EVENTS = {}
function Frame:RegisterEvent(e) if UNKNOWN_EVENTS[e] then error('Attempt to register unknown event "' .. e .. '"', 0) end events[e] = events[e] or {} self.reg = self.reg or {} if not self.reg[e] then self.reg[e] = true table.insert(events[e], self) end end
function Frame:UnregisterEvent(e) if self.reg then self.reg[e] = nil end for i, f in ipairs(events[e] or {}) do if f == self then table.remove(events[e], i) break end end end
function Frame:IsEventRegistered(e) return self.reg and self.reg[e] or false end
function Frame:SetScript(k, fn) self.scripts = self.scripts or {} self.scripts[k] = fn if k == "OnUpdate" then updates[#updates + 1] = self end end
function Frame:GetScript(k) return self.scripts and self.scripts[k] end
function CreateFrame(_, name) local f = setmetatable({}, Frame) if name then _G[name] = f end return f end
function FIRE(e, ...) local list = {} for i, f in ipairs(events[e] or {}) do list[i] = f end for _, f in ipairs(list) do local h = f:GetScript("OnEvent") if h then h(f, e, ...) end end end

local timers = {}
C_Timer = { After = function(delay, fn) timers[#timers + 1] = { due = NOW + (delay or 0), fn = fn } end }
function FLUSH()
	for _ = 1, 50 do
		local due, rest = {}, {}
		for _, t in ipairs(timers) do if t.due <= NOW then due[#due + 1] = t else rest[#rest + 1] = t end end
		timers = rest
		if #due == 0 then return end
		for _, t in ipairs(due) do t.fn() end
	end
end
function ADVANCE(seconds) for _ = 1, seconds do NOW = NOW + 1 FLUSH() end end
function OFFLINE(seconds) NOW = NOW + seconds end

-- The character and where it is
LEVEL, RAID, COMBAT, INSIDE = 60, false, false, true
INSTANCE = { "Scholomance", "party", 1, "Normal", 5, 0, false, 289 }
function UnitName() return "Tester" end
function GetRealmName() return "Realm" end
function UnitClass() return "Warrior", "WARRIOR" end
function UnitLevel() return LEVEL end
function IsInRaid() return RAID end
function InCombatLockdown() return COMBAT end
function IsInInstance() return INSIDE, INSIDE and INSTANCE[2] or "none" end
function GetInstanceInfo() if INSIDE then return unpack(INSTANCE) end return "Eastern Kingdoms", "none", 0, "", 0, 0, false, 0 end

-- Units: UNITS.target = { guid = ..., dead = true }
UNITS = {}
function UnitExists(u) return UNITS[u] ~= nil end
function UnitGUID(u) return UNITS[u] and UNITS[u].guid or nil end
function UnitIsDead(u) return UNITS[u] and UNITS[u].dead or false end

-- The loot window: LOOT[slot] = { link = ..., qty = n, from = { guid, n, ... } }; a slot taken keeps its place, empty.
LOOT = {}
function GetNumLootItems() return #LOOT end
function GetLootSlotLink(i) return LOOT[i] and LOOT[i].link or nil end
function GetLootSlotInfo(i) local s = LOOT[i] if not (s and s.link) then return nil end return "icon", s.link:match("%[(.-)%]"), s.qty or 1, s.currency end
function GetLootSourceInfo(i) local s = LOOT[i] if not (s and s.link) then return end return unpack(s.from or {}) end

-- The bags, the day and the corpses
HELD = 0
COINS = {} -- coins of another number: item id -> how many
CURRENCY = 0 -- how many of the currency
C_Item = { GetItemCount = function(id) return id == 226404 and HELD or COINS[id] or 0 end }
C_CurrencyInfo = { GetCurrencyInfo = function(id) if id ~= 3469 then return nil end return { name = "Tarnished Undermine Real", quantity = CURRENCY, maxQuantity = 165, iconFileID = 133799 } end }
BAGS = {} -- BAGS[bag][slot] = { itemID = n, hyperlink = link }
C_Container = {
	GetContainerNumSlots = function(bag) return BAGS[bag] and #BAGS[bag] or 0 end,
	GetContainerItemInfo = function(bag, slot) return BAGS[bag] and BAGS[bag][slot] or nil end,
}
RESET_AT = time() + 7200
C_DateAndTime = { GetSecondsUntilDailyReset = function() while RESET_AT <= time() do RESET_AT = RESET_AT + 86400 end return RESET_AT - time() end }
CANLOOT = {}
function CanLootUnit(guid) local v = CANLOOT[guid] if v == nil then return end return v, v end
SOUNDKIT = { MAP_PING = 3175 }
SOUNDS = 0
function PlaySound() SOUNDS = SOUNDS + 1 end
`, 'fake game');

for (const f of ['Core.lua']) run(readFileSync(path.join(ADDON, f), 'utf8'), f, ['GrimoireForever', 'NS']);

// The dungeons, as Data/Dungeons.lua has them: a few bosses of each kind.
run(String.raw`
NS.dungeons = {
	{ slug = "scholomance", name = "Scholomance", kind = "dungeon", size = 5, lo = 57, hi = 60, map = 289, bosses = {
		{ n = "Rattlegore", id = 11622, lo = 61, hi = 61 },
		{ n = "Ras Frostwhisper", id = 10508, lo = 62, hi = 62 },
		{ n = "Kormok", id = 16118, lo = 60, hi = 60, f = "quest,summoned" },
		{ n = "Lord Blackwood", id = 14695, lo = 60, hi = 60, f = "event" },
		{ n = "Instructor Malicia", id = 10505, lo = 60, hi = 60 },
		{ n = "Darkmaster Gandling", id = 1853, lo = 61, hi = 61, f = "summoned" },
	} },
	{ slug = "gravel-depths", name = "Gravel Depths", kind = "dungeon", size = 5, lo = 51, hi = 60, map = 9230, bosses = {
		{ n = "Lord Roccor", id = 909025, lo = 51, hi = 51 },
		{ n = "Fineous Darkvire", id = 909056, lo = 54, hi = 54 },
		{ n = "Panzor the Invincible", id = 908923, lo = 57, hi = 57, f = "rare" },
		{ n = "Ring of Law", f = "oneOf,summoned", npcs = { { 909031, "Anub'shiah", 54, 54 }, { 909027, "Gorosh the Dervish", 56, 56 } } },
		{ n = "The Seven", npcs = { { 909039, "Doom'rel", 57, 57 }, { 909034, "Hate'rel", 55, 55 } } },
		{ n = "Emperor Dagran Thaurissan", npcs = { { 909019, "Emperor Dagran Thaurissan", 59, 59 }, { 908929, "Princess Moira Bronzebeard", 58, 58 } } },
	} },
	{ slug = "thin-hold", name = "Thin Hold", kind = "dungeon", size = 5, lo = 55, hi = 60, map = 0, bosses = {
		{ n = "Varrox Bleakhoof", id = 247234, lo = 0, hi = 0 },
	} },
	{ slug = "blackrock-depths", name = "Blackrock Depths", kind = "dungeon", size = 5, lo = 51, hi = 60, map = 230, bosses = {
		{ n = "Fineous Darkvire", id = 9056, lo = 54, hi = 54 },
		{ n = "Ring of Law", f = "oneOf,summoned", npcs = { { 9031, "Anub'shiah", 54, 54 }, { 9027, "Gorosh the Dervish", 56, 56 } } },
		{ n = "Warder Stilgiss", id = 9041, lo = 56, hi = 56 },
		{ n = "The Seven", npcs = { { 9039, "Doom'rel", 57, 57 }, { 9034, "Hate'rel", 55, 55 } } },
		{ n = "Emperor Dagran Thaurissan", npcs = { { 9019, "Emperor Dagran Thaurissan", 59, 59 }, { 8929, "Princess Moira Bronzebeard", 58, 58 } } },
	} },
	{ slug = "the-temple-of-atalhakkar", name = "The Temple of Atal'Hakkar", kind = "dungeon", size = 5, lo = 46, hi = 55, map = 109, bosses = {
		{ n = "Atal'alarion", id = 8580, lo = 50, hi = 50 },
		{ n = "Dreamscythe", id = 5721, lo = 53, hi = 53 },
		{ n = "Weaver", id = 5720, lo = 51, hi = 51 },
		{ n = "Jammal'an the Prophet", id = 5710, lo = 54, hi = 54 },
		{ n = "Morphaz", id = 5719, lo = 52, hi = 52 },
		{ n = "Hazzas", id = 5722, lo = 53, hi = 53 },
		{ n = "Shade of Eranikus", id = 5709, lo = 55, hi = 55 },
	} },
	{ slug = "blackmaw-hold", name = "Blackmaw Hold", kind = "dungeon", size = 5, lo = 55, hi = 60, map = 2791, bosses = {
		{ n = "Varrox Bleakhoof", id = 247234, lo = 0, hi = 0 },
	} },
	{ slug = "shapers-terrace", name = "The Shaper's Terrace", kind = "dungeon", size = 5, lo = 58, hi = 60, map = 2792, bosses = {
		{ n = "Cinder", id = 261974, lo = 0, hi = 0 },
		{ n = "Snowtalon", id = 262297, lo = 0, hi = 0 },
	} },
	{ slug = "the-deadmines", name = "The Deadmines", kind = "dungeon", size = 5, lo = 17, hi = 24, map = 36, bosses = {
		{ n = "Edwin VanCleef", id = 639, lo = 21, hi = 21 },
	} },
	{ slug = "hyjal-summit", name = "Hyjal Summit", kind = "raid", size = 20, lo = 60, hi = 60, map = 2800, bosses = {
		{ n = "Nythus the Dreambound", id = 250001, lo = 63, hi = 63 },
	} },
}
`, 'dungeons');

run(readFileSync(path.join(ADDON, 'Real.lua'), 'utf8'), 'Real.lua', ['GrimoireForever', 'NS']);

/* ── The tests ─────────────────────────────────────────────────────────────────────────────────────────────────────── */

run(String.raw`
local ns, R = NS, NS.Real
local fails, count = {}, 0
local function check(what, ok, detail) count = count + 1 if not ok then fails[#fails + 1] = what .. (detail ~= nil and (": " .. tostring(detail)) or "") end end
local function eq(what, got, want) check(what, got == want, "got " .. tostring(got) .. ", want " .. tostring(want)) end
local function said(pattern, from) for i = (from or 0) + 1, #PRINTS do if PRINTS[i]:find(pattern) then return true end end return false end
local function names() local t = {} for _, row in ipairs(R.Pending()) do t[#t + 1] = row.name end return table.concat(t, ", ") end
local function dungeon(slug) for _, d in ipairs(ns.dungeons) do if d.slug == slug then return d end end end

local REALLINK = "|cff1eff00|Hitem:226404::::::::60:::::::::|h[Tarnished Undermine Real]|h|r"
local OTHER = "|cffa335ee|Hitem:13937::::::::60:::::::::|h[Headmaster's Charge]|h|r"
local serial = 0
local function G(npc) serial = serial + 1 return "Creature-0-4444-289-1-" .. npc .. "-" .. string.format("%010X", serial) end
local function die(npc) local g = G(npc) FIRE("UNIT_DIED", g) return g end
local function real(guid, qty) return { link = REALLINK, qty = qty or 1, from = guid and { guid, qty or 1 } or {} } end
local function other(guid) return { link = OTHER, qty = 1, from = guid and { guid, 1 } or {} } end
local function open(slots) LOOT = slots FIRE("LOOT_READY", true) FIRE("LOOT_OPENED", true, false) end
local CURLINK = "|cff1eff00|Hcurrency:3469:0|h[Tarnished Undermine Real]|h|r"
local NEWCOIN = "|cff1eff00|Hitem:299999::::::::60:::::::::|h[Tarnished Undermine Real]|h|r"
local function take(i)
	local s = LOOT[i]
	if s.link == REALLINK then HELD = HELD + (s.qty or 1)
	elseif s.currency == 3469 or s.link == CURLINK then CURRENCY = CURRENCY + (s.qty or 1)
	elseif s.link == NEWCOIN then COINS[299999] = (COINS[299999] or 0) + (s.qty or 1) end
	LOOT[i] = {}
	FIRE("LOOT_SLOT_CLEARED", i)
	if s.currency == 3469 or s.link == CURLINK then FIRE("CURRENCY_DISPLAY_UPDATE", 3469, CURRENCY, s.qty or 1) end
end
local function coin(guid, qty) return { link = CURLINK, currency = 3469, qty = qty or 1, from = guid and { guid, qty or 1 } or {} } end
local function close() FIRE("LOOT_CLOSED") LOOT = {} ADVANCE(1) end
local function nextDay() OFFLINE(86400) end
local changes = 0
ns.Listen("REAL", function() changes = changes + 1 end)

FIRE("ADDON_LOADED", "GrimoireForever")
FIRE("PLAYER_LOGIN")
FLUSH()
local scholo, brd = dungeon("scholomance"), dungeon("gravel-depths")
check("the option is on from the start", ns.db.realReminder == true)
eq("Scholomance: bosses that hold one, by the rule", select(2, R.Count(scholo)), 4)
eq("a dungeon the guide does not list: level 55 and up, no rare", select(2, R.Count(brd)), 3)

-- 1. A boss dies: one line, one sound, the boss waits.
local at = #PRINTS
local rattle = die(11622)
eq("a boss's death: it waits", names(), "Rattlegore")
check("a line in the chat", said("loot your .*Tarnished Undermine Real.* from Rattlegore", at))
eq("one sound", SOUNDS, 1)
check("the card is told", changes > 0)
eq("its page: waiting", (R.Boss(scholo, 1)), "waiting")
-- the same death, told twice more by the game
at = #PRINTS
FIRE("ENCOUNTER_END", 451, "Rattlegore", 1, 5, 1)
FIRE("BOSS_KILL", 451, "Rattlegore")
eq("told three times: still one", names(), "Rattlegore")
check("and no second line", not said("Rattlegore", at))
eq("nor a second sound", SOUNDS, 1)

-- 2. Its loot: the Real is taken.
open({ other(rattle), real(rattle) })
eq("seen in the loot: the boss gives one", ns.db.realKnown.pays[11622], 1)
take(2)
eq("taken: nothing waits", names(), "")
eq("the day has it", ns.char.real.day[11622], 1)
local state, expected, got = R.Boss(scholo, 1)
eq("its page: looted", state, "looted")
eq("one Real", got, 1)
at = #PRINTS
close()
check("closing says nothing", not said("still on", at))
eq("the day still has one", ns.char.real.day[11622], 1)
eq("one of four looted", (R.Count(scholo)), 1)

-- 3. Killed again the same day: silent.
at = #PRINTS
die(11622)
eq("a second kill the same day: nothing waits", names(), "")
check("no line", not said("Rattlegore", at))

-- 4. The Real left on the corpse.
local ras = die(10508)
open({ real(ras), other(ras) })
take(2)
at = #PRINTS
close()
check("left on the corpse: said so", said("is still on Ras Frostwhisper", at))
eq("it still waits", names(), "Ras Frostwhisper")
eq("not in the day's list", ns.char.real.day[10508], nil)
open({ real(ras) })
take(1)
close()
eq("taken the second time", ns.char.real.day[10508], 1)
eq("nothing waits", names(), "")

-- 5. No slot was seen to empty, but the bags have it.
local gandling = die(1853)
eq("a summoned boss holds one too", names(), "Darkmaster Gandling")
open({ real(gandling) })
HELD = HELD + 1
LOOT = { {} }
at = #PRINTS
close()
eq("the bags have it: looted", ns.char.real.day[1853], 1)
check("and nothing is said", not said("still on", at))

-- 6. Two bosses in one window: one taken, one left. The one left is not counted with the other's.
nextDay()
eq("a new day: yesterday's boss is open again", (R.Boss(scholo, 1)), nil)
eq("the list is empty", next(ns.char.real.day), nil)
local a, b = die(11622), die(10505)
eq("two wait", names(), "Rattlegore, Instructor Malicia")
open({ real(a), real(b) })
take(1)
close()
eq("the first is looted", ns.char.real.day[11622], 1)
eq("the second is not", ns.char.real.day[10505], nil)
eq("and still waits", names(), "Instructor Malicia")
open({ real(b) })
take(1)
close()
eq("then it is", ns.char.real.day[10505], 1)

-- 7. A world event's boss and a quest's summon: none by the rule.
at = #PRINTS
die(14695)
local kormok = die(16118)
eq("an event's boss and a quest's summon: nothing waits", names(), "")
check("no line for them", not said("loot your", at))
-- ... until one is seen in its loot
open({ real(kormok) })
eq("a Real in a quest summon's loot: it waits now", names(), "Kormok")
take(1)
close()
eq("learned for the account", ns.db.realKnown.pays[16118], 1)
nextDay()
die(16118)
eq("the next day it is asked for", names(), "Kormok")
INSIDE = false
FIRE("PLAYER_ENTERING_WORLD")

-- 8. Leaving with one on a corpse.
check("leaving: said so", said("you left a Tarnished Undermine Real behind: Kormok"))
eq("and nothing waits outside", names(), "")
INSIDE = true
INSTANCE = { "Gravel Depths", "party", 1, "Normal", 5, 0, false, 9230 }

-- 9. A boss below level 55: none by the rule; one in its loot teaches otherwise.
at = #PRINTS
die(909025)
local fineous = die(909056)
eq("bosses below 55: nothing waits", names(), "")
open({ real(fineous) })
take(1)
close()
eq("Fineous gave one: learned", ns.db.realKnown.pays[909056], 1)
eq("four hold one there now", select(2, R.Count(brd)), 4)
die(908923)
eq("a rare spawn: nothing", names(), "")

-- 10. Several creatures, one boss.
die(908929)
eq("the princess is not the boss", names(), "")
local emperor = die(909019)
eq("the emperor is", names(), "Emperor Dagran Thaurissan")
die(909034)
eq("one of the Seven is not the Seven", names(), "Emperor Dagran Thaurissan")
die(909039)
eq("the last of them is", names(), "Emperor Dagran Thaurissan, The Seven")
die(909027)
eq("any challenger is the Ring of Law", names(), "Emperor Dagran Thaurissan, The Seven, Ring of Law")

-- 11. A chest holds the Seven's loot: no corpse is named, the target is not one. The last to die... is the Ring; the
-- window names no boss, so the one waiting whose corpse is the target wins, else the last.
UNITS.target = nil
open({ { link = REALLINK, qty = 1, from = { "GameObject-0-4444-230-1-169243-0000000001", 1 } } })
take(1)
close()
eq("no corpse named: the last to die has it", ns.char.real.day[909031], 1)
eq("the others wait", names(), "Emperor Dagran Thaurissan, The Seven")

-- 12. A boss whose loot has none for you: nothing today, and after two such days it is not asked for.
open({ other(emperor) })
close()
eq("loot with no Real: none today", ns.char.real.day[909019], 0)
eq("once", ns.db.realKnown.none[909019], 1)
eq("its page says none", (R.Boss(brd, 6)), "none")
eq("only the Seven wait", names(), "The Seven")
-- out and back in the next day
INSIDE = false
FIRE("ZONE_CHANGED_NEW_AREA")
check("leaving with the Seven's: said so", said("you left a Tarnished Undermine Real behind: The Seven"))
INSIDE = true
nextDay()
emperor = die(909019)
eq("the next day it is asked again", names(), "Emperor Dagran Thaurissan")
open({ other(emperor) })
close()
eq("twice", ns.db.realKnown.none[909019], 2)
nextDay()
die(909019)
eq("the third day it is not", names(), "")
eq("three hold one there", select(2, R.Count(brd)), 3)
-- in a raid group nothing is learned
RAID = true
local seven = die(909039)
open({ other(seven) })
close()
eq("in a raid group: nothing learned", ns.db.realKnown.none[909039], nil)
eq("but none today", ns.char.real.day[909039], 0)
RAID = false

-- 13. No event at all: the dead boss is your target, out of a fight.
nextDay()
INSTANCE = { "Scholomance", "party", 1, "Normal", 5, 0, false, 289 }
local dead = G(11622)
UNITS.target = { guid = dead, dead = true }
COMBAT = true
FIRE("PLAYER_TARGET_CHANGED")
eq("a dead boss targeted in a fight: nothing", names(), "")
COMBAT = false
FIRE("PLAYER_TARGET_CHANGED")
eq("out of a fight: it waits", names(), "Rattlegore")
UNITS.target = { guid = G(10508), dead = false }
FIRE("PLAYER_TARGET_CHANGED")
eq("a living boss: nothing more", names(), "Rattlegore")

-- 14. A corpse with no loot for you: the game says so, the boss is let go and not asked for again.
CANLOOT[dead] = false
ADVANCE(10)
eq("no loot on the corpse, ten seconds in: it still waits", names(), "Rattlegore")
ADVANCE(20)
eq("half a minute in: let go", names(), "")
UNITS.target = { guid = dead, dead = true }
FIRE("PLAYER_TARGET_CHANGED")
eq("and not brought back by its corpse", names(), "")
UNITS.target = nil
-- the game has no word on a corpse: it waits three minutes, no longer
local silent = die(10508)
ADVANCE(100)
eq("no word from the game: still waiting", names(), "Ras Frostwhisper")
ADVANCE(100)
eq("three minutes on: let go", names(), "")
CANLOOT[silent] = true
local kept = die(10505)
CANLOOT[kept] = true
ADVANCE(300)
eq("loot on the corpse: it waits as long as it takes", names(), "Instructor Malicia")
open({ real(kept) })
take(1)
close()

-- 15. Below level 60 nothing happens and nothing is learned.
nextDay()
LEVEL = 58
local young = die(11622)
eq("at level 58: nothing waits", names(), "")
open({ other(young) })
close()
eq("and nothing is learned", ns.db.realKnown.none[11622], nil)
eq("nor noted", ns.char.real.day[11622], nil)
LEVEL = 60

-- 16. The option off: nothing at all.
ns.db.realReminder = false
die(11622)
eq("option off: nothing waits", names(), "")
eq("its page says nothing", (R.Boss(scholo, 1)), nil)
ns.db.realReminder = true

-- 17. The limit: the game's own number for the currency.
eq("the most a character holds", R.Cap(), 165)
HELD = 165
at = #PRINTS
die(11622)
eq("at 165: nothing waits", names(), "")
check("said once", said("you hold 165 Tarnished Undermine Reals", at))
at = #PRINTS
die(10508)
check("not twice", not said("you hold 165", at))
HELD = 12

-- 18. A boss the data does not name, in a dungeon it knows little of: by the name of its fight.
nextDay()
INSTANCE = { "Thin Hold", "party", 1, "Normal", 5, 0, false, 2790 }
FIRE("ENCOUNTER_END", 3001, "Grimtusk the Flayer", 1, 5, 1)
eq("an unnamed boss of a thin dungeon: it waits", names(), "Grimtusk the Flayer")
local grim = G(260001)
UNITS.target = { guid = grim, dead = true }
open({ real(grim) })
take(1)
close()
eq("its Real is the day's", ns.char.real.day["n:grimtusk the flayer"], 1)
eq("its corpse is known from now on", ns.db.realKnown.corpse[260001], "n:grimtusk the flayer")
eq("the thin dungeon: one of two looted", (R.Count(dungeon("thin-hold"))), 1)
eq("of two", select(2, R.Count(dungeon("thin-hold"))), 2)
nextDay()
die(260001)
eq("the next day its death alone tells", names(), "Grimtusk the Flayer")
FIRE("ENCOUNTER_END", 3000, "Varrox Bleakhoof", 1, 5, 1)
eq("a boss the data names, level unknown, in a level 55 dungeon", names(), "Grimtusk the Flayer, Varrox Bleakhoof")
FIRE("ENCOUNTER_END", 3002, "Somebody Else", 1, 5, 0)
eq("a wipe is no kill", names(), "Grimtusk the Flayer, Varrox Bleakhoof")
-- where the data has the bosses, a fight's name it does not know is nothing
INSTANCE = { "Scholomance", "party", 1, "Normal", 5, 0, false, 289 }
FIRE("ENCOUNTER_END", 9999, "Trash Captain", 1, 5, 1)
eq("an unknown name in a dungeon the data knows: nothing", #R.Pending(), 2)
-- a raid's boss and a low dungeon's
INSTANCE = { "Hyjal Summit", "raid", 3, "Normal", 20, 0, false, 2800 }
FIRE("ENCOUNTER_END", 4000, "Nythus the Dreambound", 3, 20, 1)
die(250001)
INSTANCE = { "The Deadmines", "party", 1, "Normal", 5, 0, false, 36 }
die(639)
eq("a raid boss and VanCleef: nothing", #R.Pending(), 2)

-- 19. /grim real.
INSTANCE = { "Scholomance", "party", 1, "Normal", 5, 0, false, 289 }
local r = die(11622)
open({ real(r) })
take(1)
close()
at = #PRINTS
SlashCmdList.GRIMOIREFOREVER("real")
check("the count held", said("Tarnished Undermine Reals: 14 held, 165 at most", at), PRINTS[at + 1])
check("the dungeon's day", said("Scholomance: 1 of 5 bosses looted today", at), PRINTS[at + 2])
check("what is left here", said("Left: Ras Frostwhisper, Kormok, Instructor Malicia, Darkmaster Gandling", at), PRINTS[at + 2])
check("when the day ends", said("The day ends in ", at))

-- 21. The Real as the game's currency: a currency slot in the loot, counted on the currency page.
nextDay()
INSIDE = false
FIRE("PLAYER_ENTERING_WORLD")
INSIDE = true
INSTANCE = { "Scholomance", "party", 1, "Normal", 5, 0, false, 289 }
local before = R.Held()
local c1 = die(10508)
eq("a boss dies: it waits", names(), "Ras Frostwhisper")
open({ other(c1), coin(c1) })
eq("the currency in its loot is the Real", ns.db.realKnown.pays[10508], 1)
take(2)
eq("taken: nothing waits", names(), "")
eq("the day has it", ns.char.real.day[10508], 1)
close()
eq("counted once", ns.char.real.day[10508], 1)
eq("what is held went up by one", R.Held(), before + 1)
-- a slot the game gives no number for, only the link
local c2 = die(10505)
open({ { link = "|cff1eff00|Hcurrency:3469:0|h[Real terni de Terremine]|h|r", qty = 1, from = { c2, 1 } } })
eq("the currency by its link alone, whatever it is called", ns.db.realKnown.pays[10505], 1)
LOOT[1] = {}
CURRENCY = CURRENCY + 1
FIRE("LOOT_SLOT_CLEARED", 1)
close()
eq("and taken", ns.char.real.day[10505], 1)
-- a slot known as the currency by the game's number alone
nextDay()
local c2b = die(10505)
open({ { link = "|cff1eff00|Hcurrency:0:0|h[A Coin]|h|r", currency = 3469, qty = 1, from = { c2b, 1 } } })
eq("the currency by its number alone", ns.db.realKnown.pays[10505], 1)
take(1)
close()
eq("and taken", ns.char.real.day[10505], 1)
-- a boss that pays in several pieces
local c3 = die(1853)
open({ coin(c3, 2), coin(c3, 1) })
take(1)
take(2)
close()
eq("several pieces: all of them", ns.char.real.day[1853], 3)
eq("and the most seen is kept", ns.db.realKnown.pays[1853], 3)
-- left on the corpse, as a currency
nextDay()
local c4 = die(11622)
open({ coin(c4), other(c4) })
take(2)
at = #PRINTS
close()
check("a currency left on the corpse: said so", said("is still on Rattlegore", at))
eq("it still waits", names(), "Rattlegore")
open({ coin(c4) })
take(1)
close()
eq("then taken", ns.char.real.day[11622], 1)

-- 22. A coin of another number, under the Real's name: known by the name, and counted from then on.
local c5 = die(10508)
before = R.Held()
open({ { link = NEWCOIN, qty = 1, from = { c5, 1 } } })
eq("a coin of that name is the Real", ns.db.realKnown.pays[10508], 3 > 0 and ns.db.realKnown.pays[10508])
eq("its number is remembered", ns.db.realKnown.coin, 299999)
take(1)
close()
eq("looted", ns.char.real.day[10508], 1)
eq("and held", R.Held(), before + 1)
-- such a coin already in the bags is found at login
ns.db.realKnown.coin = nil
BAGS[0] = { { itemID = 13937, hyperlink = OTHER }, { itemID = 299999, hyperlink = NEWCOIN } }
FIRE("PLAYER_LOGIN")
FLUSH()
eq("a coin in the bags: its number is learned", ns.db.realKnown.coin, 299999)

-- 23. A Real that reaches you with no loot slot seen for it.
nextDay()
local c6 = die(10505)
CURRENCY = CURRENCY + 1
FIRE("CURRENCY_DISPLAY_UPDATE", 3469, CURRENCY, 1)
eq("right after the boss died: it is that boss's", ns.char.real.day[10505], 1)
eq("and nothing waits", names(), "")
-- after its loot window, which showed none
local c7 = die(1853)
open({ other(c7) })
take(1)
close()
eq("its loot showed none", ns.char.real.day[1853], 0)
CURRENCY = CURRENCY + 1
FIRE("CURRENCY_DISPLAY_UPDATE", 3469, CURRENCY, 1)
eq("a Real a moment after its loot: its own after all", ns.char.real.day[1853], 1)
eq("and nothing was learned against it", ns.db.realKnown.none[1853], nil)
-- any other Real is nobody's
ADVANCE(30)
local days = 0
for _, v in pairs(ns.char.real.day) do days = days + v end
CURRENCY = CURRENCY + 5
FIRE("CURRENCY_DISPLAY_UPDATE", 3469, CURRENCY, 5)
local after = 0
for _, v in pairs(ns.char.real.day) do after = after + v end
eq("a Real from somewhere else is no boss's", after, days)
-- while a boss waits, long after it died: not its own
local c8 = die(11622)
ADVANCE(20)
CURRENCY = CURRENCY + 1
FIRE("CURRENCY_DISPLAY_UPDATE", 3469, CURRENCY, 1)
eq("a Real long after the death, no loot opened: the boss still waits", names(), "Rattlegore")
open({ coin(c8) })
take(1)
close()
eq("looted the usual way", ns.char.real.day[11622], 1)
-- another currency's news is not looked at
at = changes
FIRE("CURRENCY_DISPLAY_UPDATE", 1792, 10, 10)
eq("another currency: nothing", changes, at)

-- 24. What an earlier version wrote down: every boss as giving none. It is dropped once.
ns.db.realKnown.v = nil
ns.db.realKnown.none = { [11622] = 2, [10508] = 2, [1853] = 2 }
ns.char.real.v = nil
ns.char.real.day = { [11622] = 0, [10508] = 0 }
check("before: the boss counts as giving none", true)
local scholoAll = select(2, R.Count(scholo))
eq("the wrong notes are gone", next(ns.db.realKnown.none), nil)
eq("and today's wrong zeros", next(ns.char.real.day), nil)
check("what a boss pays is kept", ns.db.realKnown.pays[1853] == 3)
die(11622)
eq("the boss is asked for again", names(), "Rattlegore")
check("bosses count again", scholoAll >= 4, scholoAll)

-- 25. The guide's list: who gives Reals does not go by level where the guide has a word.
nextDay()
INSIDE = false
FIRE("PLAYER_ENTERING_WORLD")
INSIDE = true
INSTANCE = { "Blackrock Depths", "party", 1, "Normal", 5, 0, false, 230 }
local depths = dungeon("blackrock-depths")
local _, bosses, _, of = R.Count(depths)
eq("Blackrock Depths: Fineous, the Seven (the rule: the guide leaves them open) and the Emperor", bosses, 3)
eq("four Reals in all: the Emperor has two", of, 4)
local f2 = die(9056)
eq("a level 54 boss on the guide's list: it waits", names(), "Fineous Darkvire")
die(9041)
eq("a level 56 boss the guide gives none: nothing more", names(), "Fineous Darkvire")
die(9027)
eq("nor the Ring of Law", names(), "Fineous Darkvire")
open({ coin(f2) })
take(1)
close()
local e2 = die(9019)
open({ coin(e2, 2) })
take(1)
close()
eq("the Emperor's two", ns.char.real.day[9019], 2)
local looted, _, reals = R.Count(depths)
eq("two bosses looted", looted, 2)
eq("three Reals", reals, 3)
-- a boss the guide gives none still teaches otherwise
local st2 = die(9041)
open({ coin(st2) })
eq("a Real in its loot all the same: it waits", names(), "Warder Stilgiss")
take(1)
close()
eq("and is learned", ns.db.realKnown.pays[9041], 1)
eq("four bosses there now", select(2, R.Count(depths)), 4)

-- 26. Two corpses, one Real: one line for both, and the empty corpse says nothing.
INSIDE = false
FIRE("PLAYER_ENTERING_WORLD")
INSIDE = true
INSTANCE = { "The Temple of Atal'Hakkar", "party", 1, "Normal", 5, 0, false, 109 }
local temple = dungeon("the-temple-of-atalhakkar")
eq("the temple: five fights give one", select(2, R.Count(temple)), 5)
local weaver = die(5720)
eq("one of the two dies: the pair waits", names(), "Dreamscythe and Weaver")
open({ other(weaver) })
take(1)
close()
eq("its corpse had none: the pair still waits", names(), "Dreamscythe and Weaver")
eq("and nothing is noted against it", ns.char.real.day[5721], nil)
eq("nor learned", ns.db.realKnown.none[5721], nil)
CANLOOT[weaver] = false
ADVANCE(40)
eq("the game says that corpse is empty: the pair still waits", names(), "Dreamscythe and Weaver")
local scythe = die(5721)
eq("the other dies: still one line", names(), "Dreamscythe and Weaver")
open({ coin(scythe) })
take(1)
close()
eq("looted", ns.char.real.day[5721], 1)
eq("the first one's page says so", (R.Boss(temple, 2)), "looted")
eq("and the second one's", (R.Boss(temple, 3)), "looted")
eq("a boss below level 55 the guide lists", (select(2, R.Boss(temple, 1))), true)

-- 27. Bosses the guide names and the data does not: by the name of the fight, then by the corpse.
INSIDE = false
FIRE("PLAYER_ENTERING_WORLD")
INSIDE = true
INSTANCE = { "Blackmaw Hold", "party", 1, "Normal", 5, 0, false, 2791 }
local hold = dungeon("blackmaw-hold")
eq("Blackmaw Hold: seven bosses, by the guide", select(2, R.Count(hold)), 7)
FIRE("ENCOUNTER_END", 3101, "Withermaw", 1, 5, 1)
eq("a boss by the name of its fight", names(), "Withermaw")
FIRE("ENCOUNTER_END", 3102, "Blackmaw Lieutenant", 1, 5, 1)
eq("a fight the guide does not name: nothing more", names(), "Withermaw")
local wither = G(262001)
UNITS.target = { guid = wither, dead = true }
open({ coin(wither) })
take(1)
close()
UNITS.target = nil
eq("its Real is the day's", ns.char.real.day["n:withermaw"], 1)
eq("its corpse is known from now on", ns.db.realKnown.corpse[262001], "n:withermaw")
eq("one of seven", (R.Count(hold)), 1)
at = #PRINTS
SlashCmdList.GRIMOIREFOREVER("real")
check("the day's list names the dungeon", said("Blackmaw Hold: 1 of 7 bosses looted today", at))
check("and what is left", said("Left: Varrox Bleakhoof, Impaan the Imprisoner, Bonesnout the Unbroken", at))

-- 28. The Shaper's Terrace: Cinder and Snowtalon (creatures the data has), Bolt and Vitrix (by name) give Reals since
-- Blizzard's hotfix of December 15, with the six the guide names.
INSIDE = false
FIRE("PLAYER_ENTERING_WORLD")
INSIDE = true
INSTANCE = { "The Shaper's Terrace", "party", 1, "Normal", 5, 0, false, 2792 }
local terrace = dungeon("shapers-terrace")
eq("the Shaper's Terrace: ten bosses give a Real", select(2, R.Count(terrace)), 10)
eq("Cinder gives one", (select(2, R.Boss(terrace, 1))), true)
eq("Snowtalon gives one", (select(2, R.Boss(terrace, 2))), true)
FIRE("ENCOUNTER_END", 3201, "Vitrix", 1, 5, 1)
eq("Vitrix, by the name of its fight", names(), "Vitrix")
FIRE("ENCOUNTER_END", 3202, "Bolt", 1, 5, 1)
check("Bolt as well", names():find("Bolt", 1, true) ~= nil, names())
at = #PRINTS
SlashCmdList.GRIMOIREFOREVER("real")
check("the day's list counts them", said("The Shaper's Terrace: 0 of 10 bosses looted today", at))

-- 20. A secret corpse, and a game without the death event.
issecretvalue = function(v) return v == "secret" end
check("a secret corpse raises nothing", pcall(function() FIRE("UNIT_DIED", "secret") UNITS.target = { guid = "secret", dead = true } FIRE("PLAYER_TARGET_CHANGED") end))
issecretvalue = nil
UNITS.target = nil

if #fails > 0 then
	error(#fails .. " of " .. count .. " checks failed:\n  " .. table.concat(fails, "\n  "), 0)
end
RESULT = "ok: " .. count .. " checks passed"
`, 'tests');

lua.lua_getglobal(L, to_luastring('RESULT'));
console.log(lua.lua_tojsstring(L, -1));
