#!/usr/bin/env node
// The Dungeons page on the first raids, in the fake game (scripts/addon/fake): the whole add-on is loaded as the game
// loads it, the page is opened on a raid and on its bosses, and what it lists is read back: a boss players have
// fought has its abilities in words, how it is killed, tricks, Blizzard's changes and its sources; one nobody has
// killed says so; Onyxia keeps the world database's spells and gains the fight; a boss known by name only is found
// when one of its creatures is targeted. Run: node scripts/addon/test-dungeons.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { boot } from './fake/load.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const toc = readFileSync(path.join(here, '..', '..', 'addon', 'GrimoireForever', 'GrimoireForever.toc'), 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim().replace(/\\/g, '/'))
  .filter((l) => l && !l.startsWith('#'));
const { run, get, addon } = boot();
// The day of the item numbers is the data's own (data/meta.json): the page has to say that day, whichever it is.
const meta = JSON.parse(readFileSync(path.join(here, '..', '..', 'data', 'meta.json'), 'utf8'));
const numbersDay = new Date(`${meta.sources.wowsims.hotfixes}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
if (!/^[A-Z][a-z]+ \d{1,2}$/.test(numbersDay)) throw new Error(`data/meta.json: no day for the item numbers (${meta.sources.wowsims.hotfixes})`);

run(String.raw`
function UnitName(u) if u == "target" then return TARGET end return "Tester" end
function UnitExists(u) return u == "target" and TARGET ~= nil end
function UnitGUID(u) if u == "target" then return TARGET_GUID end return nil end
function UnitRace() return "Night Elf", "NightElf" end
function GetRealmName() return "Realm" end
function UnitClass() return "Druid", "DRUID" end
function UnitLevel() return 60 end
function UnitFactionGroup() return "Alliance" end
function GetMoney() return 0 end
UISpecialFrames = {}
C_AddOns = { IsAddOnLoaded = function() return false end }
-- A game function the fake does not have answers nothing, as a function the client lacks would be checked for.
setmetatable(_G, { __index = function(_, k)
	if type(k) == "string" and (k:match("^Unit%u") or k:match("^Get%u") or k:match("^Is%u") or k:match("^Has%u") or k:match("^Can%u")) then
		return function() return nil end
	end
end })
`, 'globals');
addon(toc);
run(`NUMBERS_DAY = ${JSON.stringify(numbersDay)}`, 'day');

run(String.raw`
FIRE("ADDON_LOADED", "GrimoireForever")
FIRE("PLAYER_LOGIN")
local ns = NS
local fails, count = {}, 0
local function check(what, ok, detail) count = count + 1 if not ok then fails[#fails + 1] = what .. (detail and (": " .. tostring(detail)) or "") end end
local function eq(what, got, want) check(what, got == want, "got " .. tostring(got) .. ", want " .. tostring(want)) end
local function plain(t) return (tostring(t or ""):gsub("|c%x%x%x%x%x%x%x%x", ""):gsub("|r", "")) end

-- The page's list of rows: the one list whose rows carry a kind.
local function rows()
	local best
	for i = 1, #ALL do
		local f = ALL[i]
		if type(f) == "table" and type(f.data) == "table" and f.SetData and f.IsVisible and f:IsVisible() then
			local r = f.data[1]
			if type(r) == "table" and r.kind then best = f.data end
		end
	end
	return best or {}
end
local function texts()
	local out = {}
	for i = 1, #ALL do
		local f = ALL[i]
		if f._regions and f.IsVisible and f:IsVisible() and f._kind ~= "GameTooltip" then
			for _, r in ipairs(f._regions) do
				if r._shown and r.GetText then
					local t = r:GetText()
					if type(t) == "string" and t ~= "" then out[#out + 1] = plain(t) end
				end
			end
		end
	end
	return out
end
local function shown(what)
	for _, t in ipairs(texts()) do if t:find(what, 1, true) then return t end end
	return nil
end
local function kinds(list)
	local heads, abilities, lines, items = {}, 0, 0, 0
	for _, r in ipairs(list) do
		if r.kind == "header" then heads[#heads + 1] = r.text
		elseif r.kind == "ability" then abilities = abilities + 1
		elseif r.kind == "line" then lines = lines + 1
		elseif r.kind == "item" then items = items + 1 end
	end
	return table.concat(heads, " | "), abilities, lines, items
end
local function bossIndex(slug, name)
	for _, d in ipairs(ns.dungeons) do
		if d.slug == slug then
			for i, b in ipairs(d.bosses) do if b.n == name then return i, b, d end end
		end
	end
end

-- The raid's own page ----------------------------------------------------------------------------------------------
ns.OpenDungeon("hyjal-summit")
check("Hyjal Summit opens", shown("Hyjal Summit") ~= nil)
check("its wings are named in the list", shown("THE UNDERGROVE") ~= nil and shown("SOUTHERN PEAKS") ~= nil)
local heads, _, lines = kinds(rows())
check("the raid's page lists Blizzard's changes to the whole raid", heads:find("Changed by Blizzard", 1, true) ~= nil, heads)
local found
for _, r in ipairs(rows()) do if r.kind == "line" and r.quiet and r.text:find("December 14", 1, true) then found = r.text end end
check("and Blizzard's word on the loot, with the day of the numbers", found and found:find("Raid weapons are item level 70", 1, true) ~= nil and found:find("The numbers here are the game's of " .. NUMBERS_DAY .. ".", 1, true) ~= nil, found)
check("each line of text on the raid's page takes the height of its words", (function() for _, r in ipairs(rows()) do if r.kind == "line" and not (r.height and r.height >= 24) then return false end end return true end)())

-- A boss players have fought --------------------------------------------------------------------------------------
local i, anara, hyjal = bossIndex("hyjal-summit", "Anara Chillwind")
eq("Anara Chillwind is the eighth boss", i, 8)
ns.OpenDungeonBoss("hyjal-summit", i)
check("her page names her", shown("Anara Chillwind") ~= nil)
check("and her place with the wing", shown("Boss 8 of 13 (Southern Peaks)") ~= nil)
check("and the game's own name for the fight", shown("The game’s list calls this fight Priestess of the Eclipse.") ~= nil)
local list = rows()
local h, abilities, lineCount, items = kinds(list)
eq("her headers", h, "Abilities | How it is killed | Tricks | Changed by Blizzard | Loot")
eq("her seven abilities", abilities, 7)
check("her loot is listed", items >= 10, items)
local first, mark
for _, r in ipairs(list) do
	if r.kind == "ability" then
		first = first or r
		if r.name == "Lunar Mark" then mark = r end
	end
end
check("an ability whose school no source gives says none", first and first.plain and first.id == nil and first.name == "Lunar Fire, Umbral Fire", first and first.name)
check("one with a school keeps it", mark and not mark.plain and mark.school == 6)
check("an ability's text is the guide's, with Blizzard's number of December 16", mark and mark.text:find("three players", 1, true) ~= nil)
check("the list shows the school beside the name", shown("Lunar Mark  Arcane") ~= nil)
check("and none where there is none", shown("Lunar Fire, Umbral Fire  ") == nil and shown("Lunar Fire, Umbral Fire") ~= nil)
-- An ability the game has no picture for shows its initials on the tile, as the site does; one it has shows it.
do
	local page
	for i = 1, #ALL do
		local f = ALL[i]
		if type(f) == "table" and f.data == list and f.rows and f:IsVisible() then page = f end
	end
	local tile, drawn
	for _, row in ipairs(page and page.rows or {}) do
		if row:IsShown() and row.icon and row.icon:IsShown() and row.name and plain(row.name:GetText()):find("^Lunar Fire, Umbral Fire") then tile = row.icon end
	end
	check("the first ability's tile holds its initials", tile and tile.initials and tile.initials:IsShown() and tile.initials:GetText() == "LF", tile and tile.initials and tile.initials:GetText())
	check("and no picture", tile and not tile.texture:IsShown())
	if tile then
		tile:SetIcon("Interface\\Icons\\spell_nature_starfall")
		check("a tile given a picture shows it and drops the letters", tile.texture:IsShown() and not tile.initials:IsShown())
		tile:SetInitials("of the  3 moons", { 1, 1, 1 })
		eq("initials: the first letters of the first two words, in capitals", tile.initials:GetText(), "OT")
		tile:SetInitials("", nil)
		eq("no name: a question mark", tile.initials:GetText(), "?")
		tile:SetInitials("Lunar Fire, Umbral Fire", nil)
	end
end
local steps, dated, by = 0, 0, nil
for _, r in ipairs(list) do
	if r.kind == "line" then
		if plain(r.text):find("^%d+%.  ") then steps = steps + 1 end
		if r.text:find("^December 1%d: ") then dated = dated + 1 end
		if r.quiet and r.text:find("^From ") then by = r.text end
	end
end
eq("the fight in five steps", steps, 5)
eq("Blizzard's five changes, dated (December 10, 11, 15, 16 and 17)", dated, 5)
check("the sources and the day they were read", by and by:find("read December 13.", 1, true) ~= nil and by:find("Progress", 1, true) ~= nil, by)
check("every row has a height", (function() for _, r in ipairs(list) do if (r.kind == "ability" or r.kind == "line") and not (r.height and r.height >= 24) then return false end end return true end)())
check("no ability's text is cut: eight lines at most", (function() for _, r in ipairs(list) do if r.kind == "ability" and r.height > 27 + 8 * 18 + 9 then return false end end return true end)())

-- Every guided boss opens ------------------------------------------------------------------------------------------
local opened, guided = 0, 0
for _, slug in ipairs({ "hyjal-summit", "barrow-deeps", "onyxias-lair" }) do
	for _, d in ipairs(ns.dungeons) do
		if d.slug == slug then
			for n, b in ipairs(d.bosses) do
				local ok, err = pcall(ns.OpenDungeonBoss, slug, n)
				check(b.n .. " opens", ok, err)
				opened = opened + 1
				if b.fight then
					guided = guided + 1
					local hh = kinds(rows())
					check(b.n .. " says how it is killed", hh:find("How it is killed", 1, true) ~= nil, hh)
				end
			end
		end
	end
end
eq("23 bosses opened, Umbrinoth among them", opened, 23)
eq("all 23 with a guide", guided, 23)

-- The last boss Blizzard counts: written from another source, read on another day --------------------------------------
local n = bossIndex("barrow-deeps", "Sonya Darkhallow")
ns.OpenDungeonBoss("barrow-deeps", n)
local sonya = kinds(rows())
check("Sonya Darkhallow has her fight", sonya:find("How it is killed", 1, true) ~= nil, sonya)
local from
for _, r in ipairs(rows()) do if r.kind == "line" and r.quiet and r.text:find("^From ") then from = r.text end end
check("with her own source and the day it was read", from and from:find("Kami Labs", 1, true) ~= nil and from:find("read December 21.", 1, true) ~= nil, from)
check("and stands behind the door", shown("(Behind the Brooch of the Wardens)") ~= nil)
ns.OpenDungeonBoss("barrow-deeps", bossIndex("barrow-deeps", "Umbrinoth"))
check("Umbrinoth is the ninth boss, with his fight", shown("Boss 9 of 9") ~= nil and (kinds(rows())):find("How it is killed", 1, true) ~= nil, tostring(shown("Boss ")) .. " / " .. (kinds(rows())))

-- Onyxia: the world database's spells, and the fight -------------------------------------------------------------
ns.OpenDungeonBoss("onyxias-lair", 1)
local oh, oa = kinds(rows())
check("Onyxia keeps her spells and gains the fight and Blizzard's change of December 16", oa >= 8 and oh:find("^Abilities | How it is killed | Changed by Blizzard | Loot") ~= nil, oh .. " / " .. oa)
local real
for _, r in ipairs(rows()) do if r.kind == "ability" and r.id then real = true end end
check("her abilities are spells of the game", real)

-- A boss known by name only is found by its target -----------------------------------------------------------------
ns.OpenDungeon("hyjal-summit")
TARGET = "Stormwraith"
ns.Open("dungeons")
check("targeting Stormwraith opens Sylvestris Dusksong", shown("Boss 7 of 13 (Verdant Labyrinth)") ~= nil)
TARGET = "Valdrus Blackthorne"
ns.Open("dungeons")
check("targeting Valdrus Blackthorne opens The Wild King", shown("Boss 13 of 13 (Deeper in the Rootspire)") ~= nil)
TARGET = "Some Treant"
ns.Open("dungeons")
check("another target changes nothing", shown("Boss 13 of 13 (Deeper in the Rootspire)") ~= nil)
-- the game writes a straight apostrophe where the data has a typographic one
ns.OpenDungeon("barrow-deeps")
TARGET = "Del'lynar Songwood"
ns.Open("dungeons")
check("targeting Del'lynar Songwood opens his page", shown("Boss 6 of 9") ~= nil, shown("Boss "))
TARGET = "Darlissa"
ns.Open("dungeons")
check("targeting Darlissa opens Ravus and Darlissa", shown("Boss 7 of 9") ~= nil, shown("Boss "))
TARGET = nil

-- The day's Tarnished Undermine Reals on a dungeon's page, and the card ---------------------------------------------
ns.OpenDungeon("scholomance")
local reals = shown("Reals today 0 of ")
check("a level 60 dungeon's page counts the day's Reals", reals ~= nil)
check("a raid's page does not", (function() ns.OpenDungeon("hyjal-summit") local t = shown("Reals today") ns.OpenDungeon("scholomance") return t == nil end)())
local ri = bossIndex("scholomance", "Rattlegore")
FIRE("UNIT_DIED", "Creature-0-4444-289-1-11622-0000000001")
check("a boss dies: the card is up", GrimoireForeverReal ~= nil and GrimoireForeverReal:IsVisible())
check("with the boss's name", shown("Loot Rattlegore") ~= nil)
ns.OpenDungeonBoss("scholomance", ri)
check("its page says the Real waits", shown("your Real is on its corpse") ~= nil)
-- looted: the Real is in its loot and is taken
GetNumLootItems = function() return 1 end
GetLootSlotLink = function() return "|cff1eff00|Hitem:226404::::::::60:::::::::|h[Tarnished Undermine Real]|h|r" end
GetLootSlotInfo = function() return "icon", "Tarnished Undermine Real", 1 end
GetLootSourceInfo = function() return "Creature-0-4444-289-1-11622-0000000001", 1 end
FIRE("LOOT_READY", true)
FIRE("LOOT_SLOT_CLEARED", 1)
FIRE("LOOT_CLOSED")
GetNumLootItems, GetLootSlotLink, GetLootSlotInfo, GetLootSourceInfo = nil, nil, nil, nil
check("taken: the card is gone", not GrimoireForeverReal:IsVisible())
FIRE("UNIT_DIED", "Creature-0-4444-289-1-10508-0000000002")
check("a second boss: the card names it", shown("Loot Rattlegore and 1 more") ~= nil or shown("Loot Ras Frostwhisper") ~= nil)
ns.Real.Dismiss()
check("the cross puts the card away", not GrimoireForeverReal:IsVisible())
ns.OpenDungeonBoss("scholomance", ri)
ns.Send("REAL")
check("a looted boss's page says so", shown("Real looted today") ~= nil)
check("the page counts one", shown("Reals today 1 of ") ~= nil)
ns.db.realReminder = false
ns.OpenDungeonBoss("scholomance", ri)
check("with the option off the page says nothing of Reals", shown("Reals today") == nil and shown("Real looted today") == nil)
ns.db.realReminder = true

-- A dungeon whose data gives no count of bosses counts the ones its list has
ns.OpenDungeonBoss("shapers-terrace", 1)
check("Cinder is the first of the two bosses the list has", shown("Boss 1 of 2") ~= nil, tostring(shown("Boss ")))
ns.OpenDungeonBoss("shapers-terrace", 2)
check("and Snowtalon the second", shown("Boss 2 of 2") ~= nil, tostring(shown("Boss ")))

-- A page of text slides to where the wheel sends it, a whole pixel at a time ---------------------------------------
do
	ns.Open("guides")
	local doc
	for i = 1, #ALL do
		local f = ALL[i]
		if type(f) == "table" and f.scroll and f.bar and f.SetBlocks and f:IsVisible() then doc = f end
	end
	check("the guides page is a page of text", doc ~= nil)
	if doc then
		local _, max = doc.bar:GetMinMaxValues()
		check("with more than its room", max > 200, max)
		local wheel = doc:GetScript("OnMouseWheel")
		wheel(doc, -1)
		eq("a turn of the wheel does not jump", doc.bar:GetValue(), 0)
		ADVANCE(0.05, 0.01)
		local part = doc.bar:GetValue()
		check("it is on its way a moment later", part > 0 and part < 48 and part == math.floor(part), part)
		ADVANCE(0.6, 0.02)
		eq("and 48 pixels down at the end", doc.bar:GetValue(), 48)
		wheel(doc, -1) wheel(doc, -1)
		ADVANCE(0.8, 0.02)
		eq("two turns go twice as far", doc.bar:GetValue(), 144)
		wheel(doc, -1)
		ADVANCE(0.03, 0.01)
		doc.bar:SetValue(10)
		ADVANCE(0.6, 0.02)
		eq("the thumb moved by hand ends the slide", doc.bar:GetValue(), 10)
		wheel(doc, 1)
		ADVANCE(0.8, 0.02)
		eq("the wheel does not go above the top", doc.bar:GetValue(), 0)
	end
end

RESULT = #fails == 0 and ("ok: " .. count .. " checks passed") or (#fails .. " of " .. count .. " failed:\n  " .. table.concat(fails, "\n  "))
`, 'test');

const result = get('RESULT');
console.log(`dungeons: ${result}`);
if (!result.startsWith('ok')) process.exitCode = 1;
