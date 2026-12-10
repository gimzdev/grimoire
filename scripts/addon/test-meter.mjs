#!/usr/bin/env node
// Tests the add-on's damage meter (UI/Meter.lua) in a Lua VM (fengari) against the strict fake game (fake/game.lua)
// with a copy of the chat window (its dock, two windows, their tabs and the lines they hold) and of the game's meter
// data (C_DamageMeter). In a fight the fake hands every number and name over as a secret value, which fails on any
// arithmetic, comparison or joining by add-on code, as in game: the meter must draw them without reading them. The
// test checks the tab's place and looks, that the chat's own windows are not added to, the lines drawn out of and in
// a fight, your own line kept in sight, the three words of the top line, and that any chat tab brings the chat back.
// DRAW=<folder> writes the meter's layout there as JSON, for fake/draw.py.
//
//   node scripts/addon/test-meter.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { boot } from './fake/load.mjs';

const DRAW = process.env.DRAW;
if (DRAW) mkdirSync(DRAW, { recursive: true });

for (const MODE of ['with the game\'s meter', 'plain', 'no meter in the client']) {
const { run, get, addon } = boot();
run(`PLAIN, NONE = ${MODE === 'plain'}, ${MODE === 'no meter in the client'}`, 'mode');

run(String.raw`
function UnitName() return "Tester" end
function GetRealmName() return "Realm" end
function UnitClass() return "Druid", "DRUID" end
function UnitLevel() return 60 end
function UnitFactionGroup() return "Alliance" end
function GetMoney() return 0 end
C_AddOns = { IsAddOnLoaded = function() return false end }
Enum = {
	DamageMeterType = { DamageDone = 0, Dps = 1, HealingDone = 2, Hps = 3, Absorbs = 4, Interrupts = 5, Dispels = 6, DamageTaken = 7, AvoidableDamageTaken = 8, Deaths = 9, EnemyDamageTaken = 10 },
	DamageMeterSessionType = { Overall = 0, Current = 1, Expired = 2 },
}
RAID_CLASS_COLORS = { WARRIOR = { r = 0.78, g = 0.61, b = 0.43 }, MAGE = { r = 0.25, g = 0.78, b = 0.92 }, DRUID = { r = 1, g = 0.49, b = 0.04 }, HUNTER = { r = 0.67, g = 0.83, b = 0.45 } }

-- The chat window, as the game's XML and Lua build it (FloatingChatFrame.xml, ChatFrame.xml): a dock with two windows
-- (General, picked, and Combat Log) and their tabs. Each window is in the LOW layer at level 5, takes no click
-- itself, and is raised over everything in its layer whenever something of it is clicked. It holds:
--   a click-anywhere button over all of it, one level under it, shown in the "IM" chat style (the game's default)
--     while the window is not the one last typed in: it takes every click on the window and makes it that one;
--   its lines in their holder, a link in one of them: the link takes its click whether the lines are seen or not.
-- The tabs are in the MEDIUM layer. A click on a tab goes through the game's FCF_Tab_OnClick, looked up by name at
-- the click as the game's XML does.
local dock = CreateFrame("Frame", "GeneralDockManager", UIParent)
dock:SetFrameStrata("LOW")
GENERAL_CHAT_DOCK = dock
IM, LAST_ACTIVE, CHAT_CLICKS, LINK_CLICKS = true, nil, 0, 0
CHATS = {}
function UPDATE_ANY()
	for _, f in ipairs(CHATS) do f.clickAnywhereButton:SetShown(IM and LAST_ACTIVE ~= f) end
end
local function chat(id, name)
	local f = CreateFrame("Frame", "ChatFrame" .. id, UIParent)
	f:SetFrameStrata("LOW") f:SetFrameLevel(5) f:SetToplevel(true) f:EnableMouse(false)
	local any = CreateFrame("Button", "ChatFrame" .. id .. "ClickAnywhereButton", f)
	any:SetAllPoints() any:SetFrameLevel(f:GetFrameLevel() - 1) any:RegisterForClicks("LeftButtonDown", "RightButtonDown")
	any:SetScript("OnClick", function() CHAT_CLICKS = CHAT_CLICKS + 1 LAST_ACTIVE = f UPDATE_ANY() end)
	f.clickAnywhereButton = any
	f.FontStringContainer = CreateFrame("Frame", nil, f) f.FontStringContainer:SetAllPoints()
	local line = f.FontStringContainer:CreateFontString(nil, "BACKGROUND", "ChatFontNormal")
	line:SetPoint("BOTTOMLEFT", 4, 4) line:SetText("[2. Trade] somebody: a line of " .. name)
	local link = CreateFrame("Button", nil, f.FontStringContainer)
	link:SetSize(160, 14) link:SetPoint("TOPLEFT", 0, -3)
	link:SetScript("OnClick", function() LINK_CLICKS = LINK_CLICKS + 1 end)
	f.link = link
	local tab = CreateFrame("Button", "ChatFrame" .. id .. "Tab", dock, "ChatTabArtTemplate")
	tab:SetFrameStrata("MEDIUM") tab:RegisterForClicks("LeftButtonUp", "RightButtonUp", "MiddleButtonUp")
	local text = tab:CreateFontString(nil, "ARTWORK", "GameFontNormalSmall")
	text:SetPoint("CENTER", 0, -5) tab:SetFontString(text) tab.Text = text tab:SetText(name)
	tab:SetID(id) tab:SetWidth(text:GetStringWidth() + 30)
	tab:SetScript("OnClick", function(self, button) FCF_Tab_OnClick(self, button) end)
	CHATS[#CHATS + 1] = f
	return f, tab
end
local c1, t1 = chat(1, "General")
local c2, t2 = chat(2, "Combat Log")
c1:SetSize(430, 160) c1:SetPoint("BOTTOMLEFT", 32, 95)
c2:SetAllPoints(c1)
LAST_ACTIVE = c1
UPDATE_ANY()
-- The dock sits on the top edge of the window's background, which stands 3 above the window (the game's anchors).
dock:SetPoint("BOTTOMLEFT", c1, "TOPLEFT", -2, 3) dock:SetPoint("BOTTOMRIGHT", c1, "TOPRIGHT", 2, 3) dock:SetHeight(26)
dock.DOCKED_CHAT_FRAMES, dock.primary, dock.selected = { c1, c2 }, c1, c1
DOCK_UPDATES = 0
function FCFDock_UpdateTabs(d, force)
	DOCK_UPDATES = DOCK_UPDATES + 1
	local prev
	for _, f in ipairs(d.DOCKED_CHAT_FRAMES) do
		local tab = _G[f:GetName() .. "Tab"]
		local on = f == d.selected
		f:SetShown(on)
		tab.ActiveLeft:SetShown(on) tab.ActiveMiddle:SetShown(on) tab.ActiveRight:SetShown(on)
		tab:SetAlpha(on and (MOUSE_ON_CHAT and 1 or 0.4) or (MOUSE_ON_CHAT and 0.6 or 0.2))
		tab:ClearAllPoints()
		if prev then tab:SetPoint("LEFT", prev, "RIGHT", 1, 0) else tab:SetPoint("BOTTOMLEFT", d, "BOTTOMLEFT", 0, 0) end
		prev = tab
	end
end
function FCF_Tab_OnClick(tab, button)
	if button == "RightButton" then MENUS = (MENUS or 0) + 1 return end
	dock.selected = _G["ChatFrame" .. tab:GetID()]
	FCFDock_UpdateTabs(dock, true)
end
FCFDock_UpdateTabs(dock, true)

-- The game's meter data. In a fight every amount and every name is a secret value.
COMBAT, AVAILABLE, RESETS = false, true, 0
DATA = {}
local function sec(v) if COMBAT then return SECRET(v) end return v end
if not NONE then
	C_DamageMeter = {
		IsDamageMeterAvailable = function() return AVAILABLE, AVAILABLE and "" or "Not kept in this place." end,
		GetCombatSessionFromType = function(sessionType, meterType)
			if issecretvalue(sessionType) or issecretvalue(meterType) or type(sessionType) ~= "number" or type(meterType) ~= "number" then error("GetCombatSessionFromType: bad arguments", 2) end
			ASKED = { sessionType, meterType }
			local list = DATA[meterType] and DATA[meterType][sessionType] or {}
			local sources, max, total = {}, 0, 0
			for i, s in ipairs(list) do
				max = math.max(max, s[3]) total = total + s[3]
				sources[i] = { name = sec(s[1]), classFilename = s[2], totalAmount = sec(s[3]), amountPerSecond = s[4] and sec(s[4]) or nil, isLocalPlayer = s[5] or false, sourceGUID = sec("Player-" .. i) }
			end
			return { combatSources = sources, maxAmount = sec(max), totalAmount = sec(total), durationSeconds = sec(60) }
		end,
		ResetAllCombatSessions = function() RESETS = RESETS + 1 DATA = {} FIRE("DAMAGE_METER_RESET") end,
	}
end
-- The game's context menus (Blizzard_Menu): the generator fills a description, kept here for the test to pick from.
MENU = nil
local function description()
	local d = { items = {} }
	function d:CreateTitle(text) self.items[#self.items + 1] = { kind = "title", text = text } end
	function d:CreateDivider() self.items[#self.items + 1] = { kind = "divider" } end
	function d:CreateButton(text, callback, data)
		if callback ~= nil and type(callback) ~= "function" then error("CreateButton: the callback must be a function", 2) end
		local e = description()
		e.kind, e.text, e.callback, e.data = "button", text, callback, data
		self.items[#self.items + 1] = e
		return e
	end
	function d:CreateRadio(text, isSelected, setSelected, data)
		if type(isSelected) ~= "function" or type(setSelected) ~= "function" then error("CreateRadio: isSelected and setSelected must be functions", 2) end
		local e = description()
		e.kind, e.text, e.isSelected, e.setSelected, e.data = "radio", text, isSelected, setSelected, data
		self.items[#self.items + 1] = e
		return e
	end
	return d
end
if not PLAIN then
	MenuUtil = {
		CreateContextMenu = function(owner, generator)
			if type(owner) ~= "table" or type(generator) ~= "function" then error("CreateContextMenu: an owner and a generator", 2) end
			local root = description()
			generator(owner, root)
			MENU = root
			return root
		end,
	}
end
function MENU_FIND(text, from) for _, e in ipairs((from or MENU).items) do if e.text == text then return e end end end
function MENU_PICK(text, from)
	local e = MENU_FIND(text, from)
	if not e then error("no menu entry " .. tostring(text), 2) end
	if e.kind == "radio" then e.setSelected(e.data) elseif e.callback then e.callback(e.data) end
	return e
end
if PLAIN then NO_TEMPLATES = true end
`, 'world');

addon(['Core.lua', 'UI/Widgets.lua', 'UI/Kit.lua', 'UI/Meter.lua']);

run(String.raw`
local ns, M = NS, NS.Meter
local fails, count = {}, 0
local function check(what, ok, detail) count = count + 1 if not ok then fails[#fails + 1] = what .. (detail and (": " .. tostring(detail)) or "") end end
local function eq(what, got, want) check(what, got == want, "got " .. tostring(got) .. ", want " .. tostring(want)) end
local dock, c1, c2, t1, t2 = GENERAL_CHAT_DOCK, ChatFrame1, ChatFrame2, ChatFrame1Tab, ChatFrame2Tab
local function lit(tab) return tab.ActiveLeft and tab.ActiveLeft:IsShown() or false end
local T, S = Enum.DamageMeterType, Enum.DamageMeterSessionType
DUMPS = {}

FIRE("ADDON_LOADED", "GrimoireForever")
FIRE("PLAYER_LOGIN")
FIRE("PLAYER_ENTERING_WORLD")
ADVANCE(1)
local tab = GrimoireForeverMeterTab
if NONE then
	check("a client that keeps no meter gets no tab", tab == nil)
	check("and nothing is said", #PRINTS == 0, PRINTS[1])
else
	-- The tab: after the chat's last, on its line, Grimoire's own.
	check("the tab is there", tab and tab:IsVisible())
	eq("after the chat window's last tab", tab:GetLeft(), t2:GetRight() + 1)
	eq("on the same line", tab:GetBottom(), t2:GetBottom())
	eq("named", tab.Text:GetText(), "Damage")
	eq("the chat's own list of windows is not added to", #dock.DOCKED_CHAT_FRAMES, 2)
	check("no chat window was made for it", ChatFrame3 == nil and dock.selected == c1)
	check("drawn unpicked", not lit(tab) or PLAIN)
	ADVANCE(0.3, 0.1)
	check("as faint as the chat's other tabs while the mouse is away", math.abs(tab:GetAlpha() - 0.22) < 0.001, tab:GetAlpha())
	MOUSE_ON_CHAT = true
	FCFDock_UpdateTabs(dock, true)
	ADVANCE(0.3, 0.1)
	check("and as clear as them under the mouse", math.abs(tab:GetAlpha() - 0.55) < 0.001, tab:GetAlpha())

	-- The chat in use before the meter: a link clicked in it raises the window over everything in its layer.
	CLICK(c1.link)
	eq("a link clicked in the chat", LINK_CLICKS, 1)
	check("raised the chat window", c1:GetFrameLevel() > 5, c1:GetFrameLevel())

	-- Opening it: the meter where the chat's lines are, the lines unseen, the picked look moved to our tab.
	CLICK(tab)
	local f = GrimoireForeverMeter
	check("a click shows the meter", f and f:IsVisible() and M.Shown())
	local l, b, w, h = RECT(f)
	local cl, cb, cw, ch = RECT(c1)
	check("exactly where the chat's lines are", l == cl and b == cb and w == cw and h == ch)
	eq("the chat's lines are unseen", c1.FontStringContainer:GetAlpha(), 0)
	check("the chat window itself stays as it was", c1:IsShown() and dock.selected == c1)
	if not PLAIN then check("our tab is drawn picked, the chat's not", lit(tab) and not lit(t1)) end
	ADVANCE(0.3, 0.1)
	eq("the tab is as clear as a picked one", tab:GetAlpha(), 1)
	check("nothing counted yet: it says so", f.note:IsVisible() and f.note:GetText() == "No fight yet.", f.note:GetText())
	eq("it asked for this fight's damage", ASKED[1] .. "/" .. ASKED[2], S.Current .. "/" .. T.DamageDone)
	eq("the top line: what is counted", f.what.label:GetText(), "Damage Done")
	eq("and which fights", f.when.label:GetText(), "Current")

	-- Out of a fight: plain numbers.
	DATA[T.DamageDone] = { [S.Current] = { { "Rani", "WARRIOR", 146000, 205.1 }, { "Tester", "DRUID", 99315, 138.9, true }, { "Pet", nil, 1500, 2 } } }
	ADVANCE(0.5, 0.1)
	local function rows() local out = {} for _, c in ipairs({ f:GetChildren() }) do if c.bar and c:IsVisible() then out[#out + 1] = c end end table.sort(out, function(x, y) return x:GetTop() > y:GetTop() end) return out end
	local r = rows()
	eq("three lines", #r, 3)
	eq("in the game's order, numbered", r[1].rank:GetText() .. " " .. r[1].name:GetText(), "1. Rani")
	eq("the total and the amount a second, as the game writes them", r[1].value:GetText(), "146 K (205.1)")
	eq("smaller totals in full", r[2].value:GetText(), "99315 (138.9)")
	local lo, hi = r[2].bar:GetMinMaxValues()
	check("the bar: its amount against the largest", lo == 0 and hi == 146000 and r[2].bar:GetValue() == 99315)
	local cr, cg = r[1].bar:GetStatusBarColor()
	check("in the class's colour", math.abs(cr - 0.78) < 0.01 and math.abs(cg - 0.61) < 0.01, cr)
	cr, cg = r[3].bar:GetStatusBarColor()
	check("grey for what has no class", cr == cg)
	check("your own line stands out: its number in gold", r[2].rank:GetFontObject() == GameFontNormalSmall and r[1].rank:GetFontObject() == GameFontHighlightSmall)
	check("the meter takes the clicks on its place: none reaches the chat behind it", f:IsMouseEnabled())
	local lx, ly = c1.link:GetCenter()
	local over = TOPMOST(lx, ly)
	check("where a link of the chat's unseen lines is, a click lands on the meter", over == f or over:GetParent() == f, over and over:GetName())
	check("the note is gone", not f.note:IsVisible())
	for _, row in ipairs(r) do
		local rl, rb, rw, rh = RECT(row)
		check("each line inside the meter", rl >= l and rl + rw <= l + w and rb >= b and rb + rh <= b + h)
		check("its name not cut short", not row.name:IsTruncated())
	end
	DUMPS["meter"] = DUMP(UIParent)

	-- In a fight: every number and name is a secret value. Drawing them must not read them.
	COMBAT = true
	DATA[T.DamageDone][S.Current] = { { "Rani", "WARRIOR", 2146000, 1205.1 }, { "Tester", "DRUID", 1099315, 938.9, true } }
	ADVANCE(0.5, 0.1)
	r = rows()
	eq("in a fight: two lines", #r, 2)
	check("the text shown is the game's secret, passed through", issecretvalue(r[1].value:GetText()) and REVEAL(r[1].value:GetText()) == "2.1 M (1205.1)", REVEAL(r[1].value:GetText()))
	check("the name too", issecretvalue(r[1].name:GetText()) and REVEAL(r[1].name:GetText()) == "Rani")
	check("the bar holds the secret amounts", issecretvalue(r[2].bar:GetValue()) and REVEAL(r[2].bar:GetValue()) == 1099315 and REVEAL(select(2, r[2].bar:GetMinMaxValues())) == 2146000)
	check("your own line still stands out", r[2].rank:GetFontObject() == GameFontNormalSmall)
	check("no error was raised", #PRINTS == 0, PRINTS[1])
	DUMPS["meter-fight"] = DUMP(UIParent)
	-- A kind with no amount a second: the total alone.
	DATA[T.Interrupts] = { [S.Current] = { { "Rani", "WARRIOR", 3 }, { "Tester", "DRUID", 1, nil, true } } }
	check("the words are clear of the chat's tabs", f.what:GetTop() < t1:GetBottom() and f.reset:GetTop() < tab:GetBottom(), f.what:GetTop() .. " under " .. t1:GetBottom())
	CLICK(f.what) CLICK(f.what) CLICK(f.what)
	eq("three clicks on: interrupts", f.what.label:GetText(), "Interrupts")
	r = rows()
	eq("a count, with no amount a second", REVEAL(r[1].value:GetText()), "3")
	CLICK(f.what, "RightButton")
	eq("a right-click goes back one", f.what.label:GetText(), "Damage Taken")
	check("nothing counted of that: it says so", f.note:IsVisible())
	CLICK(f.what) CLICK(f.what) CLICK(f.what)
	eq("round to the first again", f.what.label:GetText(), "Damage Done")
	COMBAT = false

	-- More fighters than lines: yours stays in sight, the wheel moves the rest.
	local many = {}
	for i = 1, 14 do many[i] = { "Fighter" .. i, "MAGE", 20000 - i * 1000, 50 - i } end
	many[12] = { "Tester", "DRUID", 8000, 38, true }
	DATA[T.DamageDone][S.Current] = many
	ADVANCE(0.5, 0.1)
	r = rows()
	local room = #r
	check("as many lines as fit", room >= 5 and room < 12, room)
	eq("the first at the top", r[1].name:GetText(), "Fighter1")
	eq("your own line takes the last place", r[room].name:GetText(), "Tester")
	eq("with its own number", r[room].rank:GetText(), "12.")
	WHEEL(f, -1)
	r = rows()
	eq("the wheel moves the list", r[1].name:GetText(), "Fighter2")
	for _ = 1, 20 do WHEEL(f, -1) end
	r = rows()
	eq("down to the last and no further", r[#r].name:GetText(), "Fighter14")
	for _ = 1, 20 do WHEEL(f, 1) end
	eq("and back up", rows()[1].name:GetText(), "Fighter1")

	-- The chat behind, clicked while the meter was away, is raised over everything of its layer again; in the game's
	-- "IM" chat style a window that is not the one last typed in has its click-anywhere button over all of it. The
	-- meter's words still take their clicks, and the chat behind takes none.
	CLICK(t1)
	CLICK(c1.link)
	LAST_ACTIVE = c2
	UPDATE_ANY()
	check("the chat window's click-anywhere button is up", c1.clickAnywhereButton:IsVisible())
	CLICK(tab)
	check("the meter is up again", M.Shown())
	local was = CHAT_CLICKS
	CLICK(f.what)
	eq("a word clicked over a raised chat window with its click-anywhere button up", f.what.label:GetText(), "Healing Done")
	CLICK(f.what, "RightButton")
	eq("and clicked back", f.what.label:GetText(), "Damage Done")
	eq("the chat behind took no click", CHAT_CLICKS, was)
	eq("nor did its links", LINK_CLICKS, 2)
	local wx, wy = f.what:GetCenter()
	eq("the word is the top-most thing where it stands", TOPMOST(wx, wy), f.what)
	wx, wy = f.reset:GetCenter()
	eq("and so is Reset", TOPMOST(wx, wy), f.reset)
	LAST_ACTIVE = c1
	UPDATE_ANY()

	-- All the fights; a reset takes two clicks.
	DATA[T.DamageDone][S.Overall] = { { "Tester", "DRUID", 500000, 99, true } }
	CLICK(f.when)
	eq("the other word: all the fights", f.when.label:GetText(), "Overall")
	eq("asked of the game", ASKED[1], S.Overall)
	eq("and drawn", rows()[1].value:GetText(), "500 K (99)")
	CLICK(f.when)
	eq("and back to this fight", f.when.label:GetText(), "Current")
	CLICK(f.reset)
	eq("Reset asks first", f.reset.label:GetText(), "Reset?")
	eq("and resets nothing yet", RESETS, 0)
	ADVANCE(4, 0.5)
	eq("left alone, it stands down", f.reset.label:GetText(), "Reset")
	CLICK(f.reset) CLICK(f.reset)
	eq("two clicks reset the game's meter", RESETS, 1)
	check("and the list is empty at once", #rows() == 0 and f.note:IsVisible())

	-- The game's meter not kept here: the meter says what the game says.
	AVAILABLE = false
	ADVANCE(0.5, 0.1)
	eq("where the game keeps no meter, its reason is shown", f.note:GetText(), "Not kept in this place.")
	AVAILABLE = true
	-- A reading the game refuses: said once in the meter, no error raised.
	local real = C_DamageMeter.GetCombatSessionFromType
	C_DamageMeter.GetCombatSessionFromType = function() return setmetatable({}, { __index = function() error("the game refuses this table to add-ons") end }) end
	ADVANCE(1, 0.1)
	check("a reading the game refuses is said in the meter", f.note:IsVisible() and f.note:GetText():find("not giving"), f.note:GetText())
	C_DamageMeter.GetCombatSessionFromType = real

	-- Any chat tab brings the chat back.
	CLICK(t1, "RightButton")
	check("a right-click on a chat tab (its menu) leaves the meter", M.Shown() and MENUS == 1)
	CLICK(t2)
	check("a click on a chat tab closes the meter", not M.Shown() and not f:IsVisible())
	eq("the chat's lines are seen again", c1.FontStringContainer:GetAlpha(), 1)
	check("the chat drew its own picked tab", lit(t2) and not lit(t1) and not lit(tab))
	CLICK(tab)
	check("open again, over the window now picked", M.Shown() and c2.FontStringContainer:GetAlpha() == 0 and c1.FontStringContainer:GetAlpha() == 1)
	CLICK(t2)
	check("a click on the tab of the window under it closes it too", not M.Shown() and c2.FontStringContainer:GetAlpha() == 1 and lit(t2))
	CLICK(tab)
	dock.selected = c1
	FCFDock_UpdateTabs(dock, true)
	check("another window picked some other way closes it", not M.Shown() and c2.FontStringContainer:GetAlpha() == 1)
	check("and leaves the chat's picked look to the chat", lit(t1) and not lit(t2))
	-- A new chat tab (a whisper's): ours moves after it.
	local c3 = CreateFrame("Frame", "ChatFrame11", UIParent) c3:SetAllPoints(c1) c3.FontStringContainer = CreateFrame("Frame", nil, c3)
	local plain = NO_TEMPLATES
	NO_TEMPLATES = false -- the chat's own tab is the game's, whatever the add-on finds
	local t3 = CreateFrame("Button", "ChatFrame11Tab", dock, "ChatTabArtTemplate") t3:SetID(11)
	NO_TEMPLATES = plain
	table.insert(dock.DOCKED_CHAT_FRAMES, c3)
	FCFDock_UpdateTabs(dock, true)
	eq("a new chat tab: ours moves after it", tab:GetLeft(), t3:GetRight() + 1)

	-- A right-click on the tab: the same choices in the game's own menu. A choice made there shows the meter.
	check("the chat is up", not M.Shown())
	MENU = nil
	CLICK(tab, "RightButton")
	if PLAIN then
		check("a client without the game's menus: the right-click shows the meter", MENU == nil and M.Shown())
		CLICK(t1)
	else
		check("a right-click on the tab opens a menu, the chat still up", MENU ~= nil and not M.Shown())
		eq("titled", MENU.items[1].text, "Damage meter")
		local names = {}
		for _, e in ipairs(MENU.items) do if e.kind == "radio" then names[#names + 1] = e.text end end
		eq("what is counted, then which fights", table.concat(names, ", "), "Damage Done, Healing Done, Damage Taken, Interrupts, Dispels, Current, Overall")
		check("the one in use is the one ticked", MENU_FIND("Damage Done").isSelected("damage") and not MENU_FIND("Healing Done").isSelected("healing") and MENU_FIND("Current").isSelected(false) and not MENU_FIND("Overall").isSelected(true))
		MENU_PICK("Healing Done")
		check("a choice shows the meter", M.Shown())
		eq("with what was chosen", f.what.label:GetText(), "Healing Done")
		eq("asked of the game", ASKED[2], T.HealingDone)
		MENU_PICK("Overall")
		eq("all the fights, from the menu", f.when.label:GetText(), "Overall")
		eq("asked of the game too", ASKED[1], S.Overall)
		MENU_PICK("Current")
		MENU_PICK("Damage Done")
		eq("and back", f.what.label:GetText() .. "/" .. f.when.label:GetText(), "Damage Done/Current")
		local resets = RESETS
		local sub = MENU_FIND("Reset")
		check("Reset is a step of its own", sub and sub.callback == nil and #sub.items == 1)
		MENU_PICK("Empty the game's meter", sub)
		eq("its second step resets the game's meter", RESETS, resets + 1)
		CLICK(t1)
	end
	check("a chat tab brings the chat back", not M.Shown())

	-- Options.
	CLICK(tab)
	ns.db.meterTab = false
	ns.UpdateMeterTab()
	check("turned off in Options: the tab goes, the meter with it", not tab:IsVisible() and not M.Shown())
	eq("and the chat's lines are back", c1.FontStringContainer:GetAlpha(), 1)
	ns.db.meterTab = true
	ns.UpdateMeterTab()
	check("and it comes back", tab:IsVisible())
	check("nothing was said along the way", #PRINTS == 0, PRINTS[1])
end
MISSING_REPORT = (REPORT())

if #fails > 0 then
	RESULT = #fails .. " of " .. count .. " checks failed:\n  " .. table.concat(fails, "\n  ")
else
	RESULT = "ok: " .. count .. " checks passed"
end
`, 'tests');

const result = get('RESULT');
console.log(`${MODE}: ${result}`);
if (!result.startsWith('ok')) process.exitCode = 1;
if (DRAW) {
  run('DUMP_KEYS = {} for k in pairs(DUMPS) do DUMP_KEYS[#DUMP_KEYS + 1] = k end table.sort(DUMP_KEYS)', 'keys');
  for (const key of get('table.concat(DUMP_KEYS, " ")').split(' ').filter(Boolean)) {
    writeFileSync(path.join(DRAW, `${MODE.replace(/\W+/g, '-')}-${key}.json`), get(`DUMPS["${key}"]`));
  }
}
}
