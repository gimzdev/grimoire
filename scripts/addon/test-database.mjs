#!/usr/bin/env node
// The Database page (UI/Items.lua, UI/Database.lua) in the fake game (scripts/addon/fake): the whole add-on is loaded
// as the game loads it, the page is opened on each of its five lists, and what each list holds is read back and
// compared with the data counted here on its own: the items with the other items among them, the quests of your side
// and class and those you can take now, the talents and the abilities of one class or of all. Rows are hovered and
// clicked as a player would. Run: node scripts/addon/test-database.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { boot, ADDON } from './fake/load.mjs';

const tocs = ['GrimoireForever.toc', 'GrimoireForever_Camelot.toc'].map((t) =>
  readFileSync(path.join(ADDON, t), 'utf8').split(/\r?\n/).map((l) => l.trim()));
const toc = tocs[0].map((l) => l.replace(/\\/g, '/')).filter((l) => l && !l.startsWith('#'));
const { run, get, addon } = boot();

run(String.raw`
DONE, LOG = {}, {}
function UnitName(u) return "Tester" end
function UnitExists() return false end
function UnitRace() return "Human", "Human" end
function GetRealmName() return "Realm" end
function UnitClass() return "Mage", "MAGE" end
function UnitLevel() return 30 end
function UnitFactionGroup() return "Alliance" end
function GetMoney() return 0 end
UISpecialFrames = {}
C_AddOns = { IsAddOnLoaded = function() return false end }
C_QuestLog = {
	IsQuestFlaggedCompleted = function(id) return DONE[id] == true end,
	IsOnQuest = function(id) return LOG[id] == true end,
}
PRINTS = {}
print = function(...) local t = {} for i = 1, select("#", ...) do t[#t + 1] = tostring((select(i, ...))) end PRINTS[#PRINTS + 1] = table.concat(t, " ") end
-- A game function the fake does not have answers nothing, as a function the client lacks would be checked for.
setmetatable(_G, { __index = function(_, k)
	if type(k) == "string" and (k:match("^Unit%u") or k:match("^Get%u") or k:match("^Is%u") or k:match("^Has%u") or k:match("^Can%u")) then
		return function() return nil end
	end
end })
`, 'globals');
addon(toc);

run(String.raw`
FIRE("ADDON_LOADED", "GrimoireForever")
FIRE("PLAYER_LOGIN")
local ns = NS
local G = ns.guide
local fails, count = {}, 0
local function check(what, ok, detail) count = count + 1 if not ok then fails[#fails + 1] = what .. (detail and (": " .. tostring(detail)) or "") end end
local function eq(what, got, want) check(what, got == want, "got " .. tostring(got) .. ", want " .. tostring(want)) end
local function plain(t) return (tostring(t or ""):gsub("|c%x%x%x%x%x%x%x%x", ""):gsub("|r", "")) end
local function seen(f) return type(f) == "table" and f.IsVisible and f:IsVisible() end

-- What is on the page: its one list, its one search box, a button by its label, the rows drawn.
local function lists()
	local out = {}
	for i = 1, #ALL do
		local f = ALL[i]
		if seen(f) and type(f.data) == "table" and f.SetData then out[#out + 1] = f end
	end
	return out
end
local function data() local l = lists() return #l == 1 and l[1].data or nil end
local function boxes()
	local out = {}
	for i = 1, #ALL do
		local f = ALL[i]
		if seen(f) and f._kind == "EditBox" then out[#out + 1] = f end
	end
	return out
end
local function labelled(text)
	for i = 1, #ALL do
		local f = ALL[i]
		if seen(f) and type(f.label) == "table" and f.label.GetText and plain(f.label:GetText()) == text then return f end
	end
end
local function drawn()
	local out = {}
	for i = 1, #ALL do
		local f = ALL[i]
		if seen(f) and f.item and f.sub and f.name then out[#out + 1] = f end
	end
	return out
end
local function rowOf(want)
	for _, f in ipairs(drawn()) do if want(f.item) then return f end end
end
local function type_(text) local b = boxes() if #b ~= 1 then error("one search box is expected, there are " .. #b, 2) end b[1]:SetText(text) end
local function tipText() local t = {} for i = 2, #TIP do t[#t + 1] = plain(TIP[i]) end return table.concat(t, " | ") end
local function tipHas(text) return tipText():find(text, 1, true) ~= nil end
local function press(label)
	local b = labelled(label)
	if not b then error("no button says " .. label, 2) end
	CLICK(b)
end
-- An entry of the menu a button opened.
local function pick(text)
	local menu = GrimoireForeverMenu
	if not (menu and menu:IsVisible()) then error("no menu is open", 2) end
	for _, b in ipairs(menu.buttons) do
		if b:IsVisible() and plain(b.text:GetText()) == text then CLICK(b) return end
	end
	error("the menu has no " .. text, 2)
end
local function lede()
	for i = 1, #ALL do
		local f = ALL[i]
		if seen(f) and f._regions then
			for _, r in ipairs(f._regions) do
				local t = r._shown and r.GetText and r:GetText()
				if type(t) == "string" and (t:find("Every ", 1, true) == 1 or t:find("Gear, materials", 1, true) == 1 or t:find("Your best upgrade", 1, true) == 1) then return plain(t) end
			end
		end
	end
end
local function says(text)
	for i = 1, #ALL do
		local f = ALL[i]
		if seen(f) and f._regions and f._kind ~= "GameTooltip" then
			for _, r in ipairs(f._regions) do
				local t = r._shown and r.GetText and r:GetText()
				if type(t) == "string" and plain(t) == text then return true end
			end
		end
	end
	return false
end
local function all(list, ok) for _, r in ipairs(list) do if not ok(r) then return false, r end end return true end
local function open(mode) ns.char.itemsView = mode ns.Open("items") end

-- The page and its five lists -------------------------------------------------------------------------------------------
check("the page is a tab named Database", ns.HasTab("items"))
ns.char.itemsView = "bogus"
ns.Open("items")
check("a list this version does not know opens Upgrades", labelled("Upgrades") ~= nil and lede() and lede():find("Your best upgrade", 1, true) == 1, lede())
for _, l in ipairs({ "Upgrades", "Items", "Quests", "Talents", "Abilities" }) do check("the switch has " .. l, labelled(l) ~= nil) end
eq("Upgrades has no search box", #boxes(), 0)

-- Items: gear and the other items ------------------------------------------------------------------------------------
press("Items")
eq("Items is remembered", ns.char.itemsView, "search")
eq("one list is shown", #lists(), 1)
eq("one search box is shown", #boxes(), 1)
eq("its lede", lede(), "Gear, materials, potions, recipes and the rest, with where each comes from.")
local gear, other = 0, 0
for id, it in pairs(ns.items) do if it[8] ~= "e" then gear = gear + 1 end end
for id in pairs(ns.minor) do if not ns.items[id] then other = other + 1 end end
check("the data has other items", other > 5000, other)
eq("every item with a source is listed", #data(), gear + other)
check("the count says so", says((gear + other) .. " items"))
local firstOther
for i, r in ipairs(data()) do if r.m then firstOther = i break end end
check("gear comes first", firstOther == gear + 1, firstOther)
check("sorted by item level, as it was", (function() local d = data() for i = 2, gear do if d[i - 1].it[3] < d[i].it[3] then return false end end return d[1].it[3] > d[gear].it[3] end)())
check("the other items follow, the best quality first, then by name", (function()
	local d = data()
	for i = gear + 2, #d do
		local a, b = d[i - 1].m, d[i].m
		if a[2] < b[2] or (a[2] == b[2] and a[1] > b[1]) then return false end
	end
	return d[gear + 1].m[2] > d[#d].m[2]
end)())
type_("black lotus")
local lotus
for _, r in ipairs(data()) do if r.m and r.m[1] == "Black Lotus" then lotus = r end end
check("Black Lotus is found among the other items", lotus ~= nil, #data())
check("every result has the words", all(data(), function(r) return r.lower:find("black lotus", 1, true) ~= nil end))
local row = rowOf(function(r) return r == lotus end)
check("its row is drawn with its name and its source", row and plain(row.name:GetText()) == "Black Lotus" and plain(row.sub:GetText()) == lotus.m[4] and lotus.m[4] ~= "", row and row.sub:GetText())
press("Other items")
check("without Other items it is gone", all(data(), function(r) return r.it ~= nil end))
press("Other items")
type_("")
press("Epic")
check("a quality keeps that quality of both kinds", all(data(), function(r) return (r.it and r.it[2] or r.m[2]) == 4 end))
local epicOther = 0
for _, r in ipairs(data()) do if r.m then epicOther = epicOther + 1 end end
check("and epic other items are among them", epicOther > 0)
press("Epic")
press("Usable by me")
check("Usable by me keeps gear alone", #data() > 0 and all(data(), function(r) return r.it ~= nil end))
press("Usable by me")
press("Up to my level")
check("Up to my level keeps gear alone", #data() > 0 and all(data(), function(r) return r.it ~= nil and r.it[4] <= 30 end))
press("Up to my level")
press("Sort: item level") press("Sort: required level")
check("by name, gear and other items are one list in order", (function()
	local d = data()
	local mixed = false
	for i = 2, #d do
		local a, b = d[i - 1].it and d[i - 1].it[1] or d[i - 1].m[1], d[i].it and d[i].it[1] or d[i].m[1]
		if a > b then return false end
		if (d[i - 1].m ~= nil) ~= (d[i].m ~= nil) then mixed = true end
	end
	return mixed and labelled("Sort: name") ~= nil
end)())
press("Sort: name")
eq("the whole list is back", #data(), gear + other)

-- Quests -----------------------------------------------------------------------------------------------------------------
local went
ns.Guide.GoTo = function(place) went = place end
press("Quests")
eq("Quests is remembered", ns.char.itemsView, "quests")
eq("one list is shown", #lists(), 1)
eq("one search box is shown", #boxes(), 1)
eq("its lede", lede(), "Every quest with a known start. Click one for the way to it.")
local total, mine, mageOnly = 0, 0, 0
local bit -- the mage's bit in a quest's class mask: its place in ns.classOrder
for i, slug in ipairs(ns.classOrder) do if slug == "mage" then bit = 2 ^ (i - 1) end end
check("the mage has a place among the classes", bit ~= nil)
for id, q in pairs(G.starts) do
	total = total + 1
	if (q[4] == 3 or q[4] == 1) and (q[11] == 0 or math.floor(q[11] / bit) % 2 == 1) then mine = mine + 1 end
	if q[11] ~= 0 and math.floor(q[11] / bit) % 2 == 1 then mageOnly = mageOnly + 1 end
end
check("the data has thousands of quests, some for mages alone", total > 4000 and mageOnly > 0, total .. ", " .. mageOnly)
eq("the quests of your side and class are listed", #data(), mine)
check("none is of the other side", all(data(), function(r) return r.q[4] ~= 2 end))
check("they are sorted by level", all(data(), (function() local last = -99 return function(r) local ok = r.q[2] >= last last = r.q[2] return ok end end)()))
press("My side and class")
eq("without the chip every quest is listed", #data(), total)
press("My side and class")
-- One quest, as the data has it: Bounty on Garrick Padfoot, level 5, from Deputy Willem in Elwynn Forest, after quest 18.
local q6 = G.starts[6]
eq("the data's quest 6", q6[1], "Bounty on Garrick Padfoot")
type_("garrick padfoot")
check("a search by name finds it", #data() >= 1 and data()[1].id == 6, #data())
local row = rowOf(function(r) return r.id == 6 end)
check("its row has its level and its giver", row and plain(row.level:GetText()) == tostring(q6[2]) and plain(row.sub:GetText()):find(ns.Guide.EntityName(q6[5]), 1, true) ~= nil and plain(row.sub:GetText()):find(ns.Guide.ZoneName(q6[6]), 1, true) ~= nil, row and row.sub:GetText())
check("and its experience", row and plain(row.sub:GetText()):find(q6[12] .. " XP", 1, true) ~= nil, row and row.sub:GetText())
OVER(row)
check("its tooltip says where it starts and what comes before", TIP[2] == q6[1] and tipHas("Level " .. q6[2]) and tipHas("Starts: " .. ns.Guide.EntityName(q6[5])) and tipHas("After: " .. ns.Guide.QuestName(q6[10])) and tipHas("Click for the way there"), tipText())
CLICK(row)
check("a click asks for the way to its giver", went and went.area == q6[6] and went.x == q6[7] and went.y == q6[8] and went.sub == q6[1] and went.title == ns.Guide.EntityName(q6[5]), went and went.title)
type_(ns.Guide.ZoneName(q6[6]):lower())
check("a search by zone finds the zone's quests", #data() > 10 and all(data(), function(r) return r.lower:find(ns.Guide.ZoneName(q6[6]):lower(), 1, true) ~= nil end), #data())
type_("")
-- A row that scrolls under a still pointer shows its own tooltip: the list tells it, the game sends no OnEnter.
do
	local list = lists()[1]
	local first = list.rows[1]
	OVER(first)
	eq("the first row's tooltip is the first quest's", TIP[2], list.data[1].q[1])
	local wheel = list:GetScript("OnMouseWheel")
	wheel(list, -1)
	check("the wheel moved the list", list.offset > 0, list.offset)
	-- The rows slide the last of the way: they start a turn's height low, with the rows on their way out above.
	local turn = 0
	for i = 1, list.offset do turn = turn + list.rows[i]:GetHeight() end
	eq("the rows start one turn of the wheel from their place", list.shift, turn)
	eq("the first row drawn is still the one on its way out", list.rows[1]:GetTop(), list:GetTop())
	ADVANCE(0.05, 0.01)
	check("and are on their way a moment later", list.shift > 0 and list.shift < turn, list.shift)
	ADVANCE(0.6, 0.02)
	eq("then they are in place", list.shift, 0)
	eq("the first row is at the top of the list again", list.rows[1]:GetTop(), list:GetTop())
	eq("after the wheel the tooltip is the quest now under the pointer", TIP[2], list.data[list.offset + 1].q[1])
	eq("and the tooltip still belongs to that row", GameTooltip:GetOwner(), first)
	wheel(list, 1)
	check("back up, the rows come from above", list.shift < 0, list.shift)
	ADVANCE(0.6, 0.02)
	eq("back at the top it is the first quest's again", TIP[2], list.data[1].q[1])
	-- Two turns in a row add up, and new rows put the list in place at once.
	wheel(list, -1) wheel(list, -1)
	check("two turns before the first is over add up", list.shift > turn, list.shift)
	list:SetData(list.data)
	eq("new rows end the slide", list.shift, 0)
	eq("and start from the top", list.offset, 0)
	OVER(nil)
end
-- I can take now: your level, not done, not in the log, the one before it done.
press("I can take now")
local can = 0
for id, q in pairs(G.starts) do
	if (q[4] == 3 or q[4] == 1) and (q[11] == 0 or math.floor(q[11] / bit) % 2 == 1) and q[3] <= 30 and q[10] == 0 then can = can + 1 end
end
eq("the quests you can take now: none done, so those that follow no other", #data(), can)
check("none asks for more than your level", all(data(), function(r) return r.q[3] <= 30 end))
check("quest 6 is not among them: quest 18 is not done", all(data(), function(r) return r.id ~= 6 end))
DONE[q6[10]] = true
ns.Open("items")
check("with quest 18 done, quest 6 is", not all(data(), function(r) return r.id ~= 6 end))
local taken = data()[1].id
DONE[taken] = true
ns.Open("items")
check("a quest you have done is gone", all(data(), function(r) return r.id ~= taken end))
DONE[taken] = nil
LOG[6] = true
ns.Open("items")
check("a quest in your log is gone too", all(data(), function(r) return r.id ~= 6 end))
press("I can take now")
type_("garrick padfoot")
row = rowOf(function(r) return r.id == 6 end)
check("without the chip it is listed as in your log", row and plain(row.name:GetText()) == q6[1] .. "  in your log", row and row.name:GetText())
OVER(row)
check("and its tooltip says so, and that the one before is done", tipHas("It is in your quest log.") and tipHas("(done)"), tipText())
LOG[6] = nil DONE[6] = true
ns.Open("items")
row = rowOf(function(r) return r.id == 6 end)
check("done, it says done", row and plain(row.name:GetText()) == q6[1] .. "  done", row and row.name:GetText())
type_("")
press("Sort: level")
check("by name they are in order", labelled("Sort: name") ~= nil and all(data(), (function() local last = "" return function(r) local ok = r.q[1] >= last last = r.q[1] return ok end end)()))
press("Sort: name")
-- A quest with no place: the click says so and asks for no arrow.
local placeless
for id, q in pairs(G.starts) do if (q[5] == 0 or q[6] == 0) and (q[4] == 3 or q[4] == 1) and q[11] == 0 then placeless = id break end end
if placeless then
	went = nil
	type_(G.starts[placeless][1]:lower())
	row = rowOf(function(r) return r.id == placeless end)
	OVER(row)
	check("a quest with no known place offers no way", row and not tipHas("Click for the way there"), tipText())
	CLICK(row)
	check("and a click says so", went == nil and PRINTS[#PRINTS]:find("no place for the start", 1, true) ~= nil, PRINTS[#PRINTS])
	type_("")
end

-- Talents ----------------------------------------------------------------------------------------------------------------
press("Talents")
eq("Talents is remembered", ns.char.itemsView, "talents")
eq("one list is shown", #lists(), 1)
eq("one search box is shown", #boxes(), 1)
eq("its lede", lede(), "Every talent of the nine classes, as Forever has them.")
local function talentsOf(cls) local n = 0 for _, tree in ipairs(ns.talents[cls].trees) do n = n + #tree.talents end return n end
local every = 0
for _, cls in ipairs(ns.classOrder) do every = every + talentsOf(cls) end
check("your class is the one listed", labelled("Class: Mage") ~= nil)
eq("with all its talents", #data(), talentsOf("mage"))
check("tree after tree, row after row", all(data(), (function() local last = 0 return function(r) local ok = r.order > last last = r.order return ok end end)()))
type_("arcane wrath")
local wrath = data()[1]
check("a talent is found by name", wrath and wrath.t.name == "Arcane Wrath", wrath and wrath.t.name)
row = rowOf(function(r) return r == wrath end)
check("its row names the class, the tree and its ranks", row and plain(row.sub:GetText()):find("Mage  ·  " .. wrath.tree, 1, true) == 1 and plain(row.sub:GetText()):find(wrath.t.max .. " rank", 1, true) ~= nil, row and row.sub:GetText())
OVER(row)
check("its tooltip has its text", TIP[2] == "Arcane Wrath" and tipHas(wrath.t.desc[#wrath.t.desc]), tipText())
check("the talents that only speak of it come after", #data() > 1 and all(data(), (function() local text = false return function(r) local named = r.t.name:lower():find("arcane wrath", 1, true) ~= nil if not named then text = true end return named ~= text end end)()), #data())
type_("")
CLICK(labelled("Class: Mage"))
pick("All classes")
check("the button says all", labelled("Class: all") ~= nil)
eq("all classes: every talent", #data(), every)
type_("stun")
check("a word of a talent's text finds talents of several classes", (function() local c = {} for _, r in ipairs(data()) do c[r.cls] = true end local n = 0 for _ in pairs(c) do n = n + 1 end return n > 1 end)(), #data())
type_("")
CLICK(labelled("Class: all"))
pick("Warrior")
eq("one other class: its talents", #data(), talentsOf("warrior"))

-- Abilities: the class chosen for the talents is the one listed ---------------------------------------------------------------
press("Abilities")
eq("Abilities is remembered", ns.char.itemsView, "abilities")
eq("one list is shown", #lists(), 1)
eq("one search box is shown", #boxes(), 1)
eq("its lede", lede(), "Every ability a trainer teaches, with the level of each rank.")
local function namesOf(cls) local s, n = {}, 0 for _, a in ipairs(ns.abilities[cls]) do if not s[a.name] then s[a.name] = true n = n + 1 end end return n end
check("the class picked on Talents is kept", labelled("Class: Warrior") ~= nil)
eq("one row an ability", #data(), namesOf("warrior"))
CLICK(labelled("Class: Warrior"))
pick("Mage")
type_("fireball")
local fb = data()[1]
local ranks = 0
for _, a in ipairs(ns.abilities.mage) do if a.name == "Fireball" then ranks = ranks + 1 end end
check("Fireball has all its ranks in one row", fb and fb.name == "Fireball" and #fb.ranks == ranks and ranks > 1, fb and #fb.ranks)
row = rowOf(function(r) return r == fb end)
check("its row gives the level of each", row and plain(row.sub:GetText()) == "Mage  ·  " .. ranks .. " ranks, at levels " .. (function() local l = {} for _, a in ipairs(fb.ranks) do l[#l + 1] = a.level end return table.concat(l, ", ") end)(), row and row.sub:GetText())
OVER(row)
check("its tooltip is the game's own, of the last rank", TIP[1] == "SetSpellByID" and TIP[2] == fb.ranks[#fb.ranks].id, tipText())
UNKNOWN_SPELLS = true
OVER(row)
check("and Grimoire's lines where the game does not know the spell", TIP[1] == "SetText" and TIP[2] == "Fireball" and tipHas("Learned at level " .. fb.ranks[#fb.ranks].level), tipText())
UNKNOWN_SPELLS = nil
type_("")

-- The commands ------------------------------------------------------------------------------------------------------------
SlashCmdList.GRIMOIREFOREVER("quests")
eq("/grim quests opens the quests", ns.char.itemsView, "quests")
check("on the page", ns.IsOpen("items") and labelled("My side and class") ~= nil)
ns.Open("dungeons")
check("another page is open", not ns.IsOpen("items"))
SlashCmdList.GRIMOIREFOREVER("database")
check("/grim database opens the page where it was", ns.IsOpen("items") and ns.char.itemsView == "quests" and labelled("My side and class") ~= nil)
SlashCmdList.GRIMOIREFOREVER("gear")
eq("/grim gear opens Upgrades", ns.char.itemsView, "gear")
check("and no list of the others is left on the page", #boxes() == 0 and labelled("My side and class") == nil and labelled("Class: Mage") == nil)
SlashCmdList.GRIMOIREFOREVER("items")
eq("/grim items opens the items", ns.char.itemsView, "search")
check("with its own parts alone", #boxes() == 1 and labelled("Other items") ~= nil and labelled("My side and class") == nil)

if #fails > 0 then
	RESULT = #fails .. " of " .. count .. " checks failed:\n  " .. table.concat(fails, "\n  ")
else
	RESULT = "ok: " .. count .. " checks passed"
end
`, 'tests');

const result = get('RESULT');
console.log(`database: ${result}`);
if (!result.startsWith('ok')) process.exitCode = 1;

// Both load orders name the file, after the page it adds to and after the data it lists.
for (const [i, lines] of tocs.entries()) {
  const at = (f) => lines.indexOf(f);
  const after = ['UI\\Items.lua', 'UI\\Widgets.lua', 'Guide.lua', 'Data\\Guide.lua', 'Data\\Talents.lua', 'Data\\Abilities.lua', 'Data\\Minor.lua'];
  if (at('UI\\Database.lua') < 0 || !after.every((f) => at(f) >= 0 && at(f) < at('UI\\Database.lua'))) {
    console.log(`${['GrimoireForever.toc', 'GrimoireForever_Camelot.toc'][i]}: UI\\Database.lua is not in its place`);
    process.exitCode = 1;
  }
}
