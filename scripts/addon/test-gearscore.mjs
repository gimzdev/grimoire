#!/usr/bin/env node
// Tests the add-on's GearScore (GearScore.lua) and its one line in tooltips (Tooltip.lua) in a Lua VM (fengari) against
// a fake game: items with a level, a quality and a slot, the gear a unit wears, the game's inspection (asked, then
// answered a moment later), combat, the game's own Inspect window, and tooltips. The arithmetic is held against numbers
// worked out by hand from the published formula. The whole test runs twice: alone, and beside another GearScore
// add-on, where Grimoire leaves player tooltips to it.
//
//   node scripts/addon/test-gearscore.mjs
//
// fengari is not one of the site's dependencies: install it next to the repo (npm install --no-save fengari) or point
// FENGARI at a copy.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let fengari;
for (const p of [process.env.FENGARI, 'fengari', '/tmp/luap/node_modules/fengari', '/tmp/fengari/node_modules/fengari'].filter(Boolean)) {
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

for (const OTHER of [false, true]) {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const run = (code, name, args = []) => {
    if (lauxlib.luaL_loadbuffer(L, to_luastring(code), null, to_luastring(name)) !== lua.LUA_OK) throw new Error(lua.lua_tojsstring(L, -1));
    for (const a of args) {
      if (a === 'NS') lua.lua_getglobal(L, to_luastring('NS'));
      else lua.lua_pushstring(L, to_luastring(a));
    }
    if (lua.lua_pcall(L, args.length, 0, 0) !== lua.LUA_OK) throw new Error(`${name}: ${lua.lua_tojsstring(L, -1)}`);
  };

  /* ── The fake game ───────────────────────────────────────────────────────── */

  run(`OTHER = ${OTHER}`, 'mode');
  run(
    String.raw`
NS = {}
PRINTS = {}
print = function(...) local t = {} for i = 1, select("#", ...) do t[#t + 1] = tostring((select(i, ...))) end PRINTS[#PRINTS + 1] = table.concat(t, " ") end
SlashCmdList = {}
unpack = unpack or table.unpack
strtrim = function(s) return (s:gsub("^%s+", ""):gsub("%s+$", "")) end
function strsplit(sep, s) local out = {} for part in (s .. sep):gmatch("(.-)" .. sep:gsub("%p", "%%%0")) do out[#out + 1] = part end return unpack(out) end
function geterrorhandler() return function(e) error(e, 0) end end

NOW = 1000
function GetTime() return NOW end
time = function() return 1794000000 + math.floor(NOW) end

local events = {}
local function noop() end
Frame = {}
Frame.__index = function(_, k)
	local v = rawget(Frame, k)
	if v ~= nil then return v end
	if type(k) == "string" and k:match("^%u") then return noop end
end
function Frame:RegisterEvent(e) events[e] = events[e] or {} self.reg = self.reg or {} if not self.reg[e] then self.reg[e] = true table.insert(events[e], self) end end
function Frame:SetScript(k, fn) self.scripts = self.scripts or {} self.scripts[k] = fn end
function Frame:GetScript(k) return self.scripts and self.scripts[k] end
function Frame:IsShown() return self.shown end
function CreateFrame(_, name) local f = setmetatable({ shown = true }, Frame) if name then _G[name] = f end return f end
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
function ADVANCE(seconds) for _ = 1, seconds * 10 do NOW = NOW + 0.1 FLUSH() end end

C_CurrencyInfo = { GetCoinTextureString = function(c) return "$" .. c end }
C_AddOns = { IsAddOnLoaded = function(name) return OTHER and name == "Gearscore_Forever" end }
Enum = { TooltipDataType = { Item = 0, Unit = 1 } }

-- Items: id -> { name, quality, level, slot }. A link names its id; LEVEL gives a link another level than the item's own.
ITEMS = {
	[100] = { "Helm of Tests", 4, 66, "INVTYPE_HEAD" },
	[101] = { "Blue Chestpiece", 3, 60, "INVTYPE_CHEST" },
	[102] = { "Green Legs", 2, 50, "INVTYPE_LEGS" },
	[103] = { "Epic Trinket", 4, 66, "INVTYPE_TRINKET" },
	[104] = { "Big Axe", 3, 63, "INVTYPE_2HWEAPON" },
	[105] = { "Thunderfury", 5, 80, "INVTYPE_WEAPON" },
	[106] = { "White Shirt", 1, 20, "INVTYPE_BODY" },
	[107] = { "Blue Shoulders", 3, 60, "INVTYPE_SHOULDER" },
	[108] = { "Blue Bow", 3, 58, "INVTYPE_RANGEDRIGHT" },
	[109] = { "Blue Sword", 3, 58, "INVTYPE_WEAPON" },
	[110] = { "Linen Cloth", 1, 5, "" },
	[111] = { "Epic Chest of Later", 4, 200, "INVTYPE_CHEST" },
	[112] = { "White Sword", 1, 20, "INVTYPE_WEAPON" },
	[113] = { "Tabard", 1, 1, "INVTYPE_TABARD" },
}
LOADED = {} -- an id set to false here is not loaded yet
LEVEL = {}
function LINK(id) return "|cffffffff|Hitem:" .. id .. "::::::::60:::::|h[" .. ITEMS[id][1] .. "]|h|r" end
local function idOf(x) if type(x) == "number" then return x end return tonumber(tostring(x):match("item:(%d+)")) end
local function info(x)
	local id = idOf(x)
	local it = id and ITEMS[id]
	if not it or LOADED[id] == false then return nil end
	return it[1], LINK(id), it[2], it[3], 0, "", "", 1, it[4], "icon" .. id, 100
end
C_Item = { GetItemInfo = info, GetDetailedItemLevelInfo = function(x) local id = idOf(x) return id and LEVEL[id] or (id and ITEMS[id] and ITEMS[id][3]) end }

-- Units: the gear each wears (slot -> item id), their class and their guid.
GEAR = {
	player = { [1] = 100, [5] = 101, [7] = 102, [13] = 103, [16] = 109, [4] = 106, [19] = 113 },
	mouseover = nil,
}
GUID = { player = "Player-1-0000AAAA" }
CLASS = { player = "WARRIOR" }
INSPECTED = {} -- guids whose gear the game has sent
function UnitGUID(unit) return GUID[unit] end
function UnitExists(unit) return GUID[unit] ~= nil end
function UnitIsPlayer(unit) local g = GUID[unit] return g ~= nil and g:sub(1, 7) == "Player-" end
function UnitIsUnit(a, b) return GUID[a] ~= nil and GUID[a] == GUID[b] end
function UnitClass(unit) return "Class", CLASS[unit] or "WARRIOR" end
function UnitName() return "Tester" end
function GetRealmName() return "Realm" end
local function visible(unit) return unit == "player" or (GUID[unit] and INSPECTED[GUID[unit]]) end
function GetInventoryItemID(unit, slot) return visible(unit) and GEAR[unit] and GEAR[unit][slot] or nil end
function GetInventoryItemLink(unit, slot)
	local id = GetInventoryItemID(unit, slot)
	if not id or NOLINK and NOLINK[id] then return nil end
	return LINK(id)
end
COMBAT, NEAR, CAN, ASKS, CLEARS = false, true, true, {}, 0
function InCombatLockdown() return COMBAT end
function CanInspect() return CAN end
function CheckInteractDistance() if COMBAT then error("CheckInteractDistance is restricted in combat") end return NEAR end
function NotifyInspect(unit) ASKS[#ASKS + 1] = GUID[unit] end
function ClearInspectPlayer() CLEARS = CLEARS + 1 end
-- The game's answer to an inspection: the gear is there, and the event says whose.
function ANSWER(unit) INSPECTED[GUID[unit]] = true FIRE("INSPECT_READY", GUID[unit]) end

-- Tooltips: the post-calls the add-on adds, and a tooltip that remembers its lines and its unit.
POSTCALLS = {}
TooltipDataProcessor = { AddTooltipPostCall = function(kind, fn) POSTCALLS[kind] = fn end }
function TOOLTIP(name)
	local t = { lines = {}, name = name }
	function t:AddDoubleLine(a, b) self.lines[#self.lines + 1] = { a, b } if self.name then _G[self.name .. "TextLeft" .. (#self.lines + 1)] = { GetText = function() return a end } end end
	function t:AddLine(a) self.lines[#self.lines + 1] = { a } if self.name then _G[self.name .. "TextLeft" .. (#self.lines + 1)] = { GetText = function() return a end } end end
	function t:GetName() return self.name end
	function t:NumLines() return #self.lines + 1 end
	function t:GetUnit() return "Name", self.unit end
	function t:IsShown() return self.shown end
	function t:Show() self.shown = true self.laidOut = (self.laidOut or 0) + 1 end
	function t:SetUnit(unit) self.unit, self.lines, self.shown = unit, {}, true self.redrawn = (self.redrawn or 0) + 1 POSTCALLS[Enum.TooltipDataType.Unit](self, { guid = GUID[unit] }) end
	function t:GetItem() return self.itemName, self.link end
	return t
end
GameTooltip = TOOLTIP("GameTooltip")
function HOVER(unit) GameTooltip:SetUnit(unit) return GameTooltip end
`,
    'fake game',
  );

  for (const f of ['Core.lua', 'GearScore.lua', 'Tooltip.lua']) {
    run(readFileSync(path.join(ADDON, f), 'utf8'), f, ['GrimoireForever', 'NS']);
  }

  /* ── The tests ───────────────────────────────────────────────────────────── */

  run(
    String.raw`
local ns, G = NS, NS.GearScore
local fails, count = {}, 0
local function check(what, ok, detail) count = count + 1 if not ok then fails[#fails + 1] = what .. (detail and (": " .. tostring(detail)) or "") end end
local function eq(what, got, want) check(what, got == want, "got " .. tostring(got) .. ", want " .. tostring(want)) end
local function gearLine(t) for _, l in ipairs(t.lines) do if l[1] == "GearScore" then return l[2] end end end
local function gearLines(t) local n = 0 for _, l in ipairs(t.lines) do if tostring(l[1]):find("GearScore", 1, true) then n = n + 1 end end return n end

FIRE("ADDON_LOADED", "GrimoireForever")
FIRE("PLAYER_LOGIN")
FLUSH()
eq("on to start with", ns.db.tooltipGearScore, true)

-- The arithmetic, against numbers worked out by hand: floor((level - a) / b * 1.8618 * slot * quality).
eq("an epic chest of level 66", G.Score(66, 4, "INVTYPE_CHEST"), 75)
eq("a rare chest of level 60", G.Score(60, 3, "INVTYPE_CHEST"), 61)
eq("uncommon legs of level 50", G.Score(50, 2, "INVTYPE_LEGS"), 39)
eq("an epic trinket weighs 0.5625", G.Score(66, 4, "INVTYPE_TRINKET"), 42)
eq("a two-hander weighs 2", G.Score(63, 3, "INVTYPE_2HWEAPON"), 128)
eq("rare shoulders weigh 0.75", G.Score(60, 3, "INVTYPE_SHOULDER"), 45)
eq("a ranged weapon weighs 0.3164", G.Score(58, 3, "INVTYPE_RANGEDRIGHT"), 18)
eq("a legendary counts as an epic, times 1.3", G.Score(80, 5, "INVTYPE_WEAPON"), 118)
eq("a white item counts for next to nothing", G.Score(20, 1, "INVTYPE_WEAPON"), 0)
eq("an epic of level 200, by the later terms", G.Score(200, 4, "INVTYPE_CHEST"), 310)
eq("an epic of level 150, by Classic's", G.Score(150, 4, "INVTYPE_CHEST"), 192)
eq("a rare of level 150, by the later terms", G.Score(150, 3, "INVTYPE_CHEST"), 157)
eq("a rare of level 140, by Classic's", G.Score(140, 3, "INVTYPE_CHEST"), 144)
eq("an uncommon of level 140, by the later terms", G.Score(140, 2, "INVTYPE_CHEST"), 124)
eq("a shirt scores nothing", G.Score(20, 1, "INVTYPE_BODY"), 0)
eq("a tabard is not gear", G.Score(1, 1, "INVTYPE_TABARD"), nil)
eq("nor is cloth", G.Score(5, 1, ""), nil)

-- An item, by link or id.
local score, level, quality, slot = G.Item(LINK(100))
eq("an item's score", score, 75)
eq("its level", level, 66)
eq("its quality", quality, 4)
eq("its slot", slot, "INVTYPE_HEAD")
eq("by id too", (G.Item(101)), 61)
eq("something not worn", G.Item(110), nil)
LOADED[100] = false
eq("an item the game has not loaded", G.Item(LINK(100)), nil)
LOADED[100] = nil
LEVEL[101] = 63
eq("the level this very item has counts", select(2, G.Item(LINK(101))), 63)
LEVEL[101] = nil

-- A unit: every slot but the shirt and the tabard.
local total, avg, mid, whole = G.Unit("player")
eq("helm 75 + chest 61 + legs 39 + trinket 42 + sword 59", total, 276)
eq("the average item level of the five", avg, math.floor((66 + 60 + 50 + 66 + 58) / 5))
eq("the middle quality of the pieces", mid, 3)
eq("all read", whole, true)
-- A two-hander with something in the other hand: each counts half.
GEAR.player[16], GEAR.player[17] = 104, 109
eq("a two-hander and an off hand: half each", (G.Unit("player")), 75 + 61 + 39 + 42 + math.floor(128 * 0.5 + 59 * 0.5))
GEAR.player[17] = nil
eq("a two-hander alone counts whole", (G.Unit("player")), 75 + 61 + 39 + 42 + 128)
-- A hunter: the bow is the weapon.
CLASS.player = "HUNTER"
GEAR.player[16], GEAR.player[18] = 109, 108
eq("a hunter: the melee weapon times 0.3164, the bow times 5.3224", (G.Unit("player")), math.floor(75 + 61 + 39 + 42 + 59 * 0.3164 + 18 * 5.3224))
CLASS.player = "WARRIOR"
GEAR.player[18] = nil
-- A piece whose link has not arrived.
NOLINK = { [100] = true }
local _, _, _, partial = G.Unit("player")
eq("a piece still loading: not all read", partial, false)
NOLINK = nil

-- Your own tooltip: one line, the score and the item level.
local t = HOVER("player")
if OTHER then
	eq("beside another GearScore add-on: no line on players", gearLines(t), 0)
else
	eq("one line", gearLines(t), 1)
	check("the score and the item level on it", gearLine(t) and gearLine(t):find("276", 1, true) and gearLine(t):find("iLvl 60", 1, true), gearLine(t))
	eq("no inspection for yourself", #ASKS, 0)
end

-- Another player: inspected once, out of combat and in range; the line comes with the answer.
GUID.mouseover, CLASS.mouseover = "Player-1-0000BBBB", "MAGE"
GEAR.mouseover = { [1] = 100, [5] = 111, [16] = 105 }
t = HOVER("mouseover")
if OTHER then
	eq("no inspection either: that add-on does its own", #ASKS, 0)
	eq("and no line", gearLines(t), 0)
else
	eq("pointing at a player asks the game once", #ASKS, 1)
	eq("for that player", ASKS[1], "Player-1-0000BBBB")
	eq("no line before the answer", gearLines(t), 0)
	HOVER("mouseover")
	eq("pointing again while it is asked asks nothing more", #ASKS, 1)
	local drawn = GameTooltip.redrawn
	ANSWER("mouseover")
	ADVANCE(1)
	eq("the answer is kept", (G.Known("Player-1-0000BBBB")), 75 + 310 + 118)
	eq("the tooltip still on that player is not built again", GameTooltip.redrawn, drawn)
	check("it gets its line", gearLine(GameTooltip) and gearLine(GameTooltip):find("503", 1, true) and gearLine(GameTooltip):find("iLvl 115", 1, true), gearLine(GameTooltip))
	check("and is laid out again", (GameTooltip.laidOut or 0) >= 1)
	eq("one line, not two", gearLines(GameTooltip), 1)
	FIRE("INSPECT_READY", "Player-1-0000BBBB")
	ADVANCE(1)
	eq("a second answer adds no second line", gearLines(GameTooltip), 1)
	check("the game's inspection is handed back", CLEARS >= 1)
	ADVANCE(60)
	HOVER("mouseover")
	eq("a score read a minute ago is not asked for again", #ASKS, 1)
	ADVANCE(601)
	HOVER("mouseover")
	eq("after ten minutes it is", #ASKS, 2)
	check("the old score shows meanwhile", gearLine(GameTooltip) ~= nil)
	ANSWER("mouseover")
	ADVANCE(1)

	-- Not in a fight, not out of range, not while the game's own Inspect window is open, never two at once.
	GUID.target, GEAR.target = "Player-1-0000CCCC", { [1] = 100 }
	local asks = #ASKS
	COMBAT = true
	local ok = pcall(HOVER, "target")
	check("in a fight nothing breaks", ok)
	eq("and nobody is inspected", #ASKS, asks)
	check("a score read before the fight still shows in it", gearLine(HOVER("mouseover")) ~= nil)
	COMBAT = false
	NEAR = false
	HOVER("target")
	eq("out of range: no inspection", #ASKS, asks)
	NEAR = true
	CAN = false
	HOVER("target")
	eq("a player the game does not let you inspect: none", #ASKS, asks)
	CAN = true
	InspectFrame = CreateFrame("Frame")
	HOVER("target")
	eq("the game's Inspect window open: none", #ASKS, asks)
	InspectFrame.shown = false
	ADVANCE(2)
	HOVER("target")
	eq("then it goes", #ASKS, asks + 1)
	GUID.focus, GEAR.focus = "Player-1-0000DDDD", { [1] = 100 }
	HOVER("focus")
	eq("one inspection at a time", #ASKS, asks + 1)
	-- No answer: after a few seconds the next player can be asked.
	ADVANCE(5)
	HOVER("focus")
	eq("an unanswered inspection does not block the next", #ASKS, asks + 2)
	-- The player walked away before the answer: nothing is read, nothing breaks.
	local guid = GUID.focus
	INSPECTED[guid] = true
	GUID.focus = nil
	local fine = pcall(function() FIRE("INSPECT_READY", guid) ADVANCE(1) end)
	check("an answer for a player no longer there is dropped", fine and G.Known(guid) == nil)

	-- A creature gets no GearScore line, and a guid the game keeps secret is left alone.
	GUID.npc = "Creature-0-1-2-3-12345-0000"
	eq("a creature: no line", gearLines(HOVER("npc")), 0)
	issecretvalue = function(v) return v == "secret" end
	local quiet = pcall(POSTCALLS[Enum.TooltipDataType.Unit], TOOLTIP(), { guid = "secret" })
	check("a secret guid raises nothing", quiet)
	issecretvalue = nil

	-- Another add-on's GearScore line is not repeated.
	local theirs = TOOLTIP("TheirTip")
	theirs.unit = "player"
	theirs:AddDoubleLine("GearScore: 276", "iLvl 60")
	POSTCALLS[Enum.TooltipDataType.Unit](theirs, { guid = GUID.player })
	eq("a tooltip that has a GearScore line gets no second one", gearLines(theirs), 1)

	-- Your gear changes: read again.
	GEAR.player = { [1] = 100 }
	FIRE("PLAYER_EQUIPMENT_CHANGED", 5)
	check("new gear, new score", gearLine(HOVER("player")) and gearLine(GameTooltip):find("75", 1, true), gearLine(GameTooltip))
end

-- An item's tooltip: one line for something you can wear, none for anything else.
local it = TOOLTIP()
it.link = LINK(100)
POSTCALLS[Enum.TooltipDataType.Item](it, { id = 100 })
eq("a helm: one GearScore line", gearLines(it), 1)
check("its score and its item level", gearLine(it) and gearLine(it):find("75", 1, true) and gearLine(it):find("iLvl 66", 1, true), gearLine(it))
it = TOOLTIP()
POSTCALLS[Enum.TooltipDataType.Item](it, { id = 110 })
eq("cloth: none", gearLines(it), 0)
it = TOOLTIP()
POSTCALLS[Enum.TooltipDataType.Item](it, { id = 113 })
eq("a tabard: none", gearLines(it), 0)
it = TOOLTIP()
ns.db.tooltipItems = false
POSTCALLS[Enum.TooltipDataType.Item](it, { id = 100 })
eq("with the price lines off, the GearScore line still shows", #it.lines, 1)
ns.db.tooltipItems = true

-- Turned off in Options: no line anywhere, and nobody is inspected.
ns.db.tooltipGearScore = false
local asked = #ASKS
it = TOOLTIP()
POSTCALLS[Enum.TooltipDataType.Item](it, { id = 100 })
eq("off: no line on items", gearLines(it), 0)
GUID.target, GEAR.target = "Player-1-0000EEEE", { [1] = 100 }
ADVANCE(3)
eq("off: no line on players", gearLines(HOVER("target")), 0)
eq("off: no inspection", #ASKS, asked)
ns.db.tooltipGearScore = true
check("no error was printed", #PRINTS == 0, PRINTS[1])

if #fails > 0 then
	RESULT = #fails .. " of " .. count .. " checks failed:\n  " .. table.concat(fails, "\n  ")
else
	RESULT = "ok: " .. count .. " checks passed"
end
`,
    'tests',
  );

  lua.lua_getglobal(L, to_luastring('RESULT'));
  const result = lua.lua_tojsstring(L, -1);
  console.log(`${OTHER ? 'beside another GearScore add-on' : 'alone'}: ${result}`);
  if (!result.startsWith('ok')) process.exitCode = 1;
}
