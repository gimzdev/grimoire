#!/usr/bin/env node
// Tests the add-on's damage meter (UI/Meter.lua) in a Lua VM (fengari) against the strict fake game (fake/game.lua)
// with a copy of the chat window (its dock, two windows, their tabs and the lines they hold) and of the game's meter
// data (C_DamageMeter). In a fight the fake hands every number and name over as a secret value, which fails on any
// arithmetic, comparison or joining by add-on code, as in game: the meter must draw them without reading them. The
// test checks the tab's place and looks, that the chat's own windows are not added to, the lines drawn out of and in
// a fight (the look: the chat's own font, white with a thin outline, never larger than 15 however large the chat's
// text is, on bars in the class's own colour, a little darker, under a shade that gives them depth, a gap between
// them, and white read on whatever the class), your own line kept in sight, the top line (three pieces of text: two
// of them the game's dropdown buttons bare of their art, words that a click moves on where the client has no such
// button), and that any chat tab brings the chat back.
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
RAID_CLASS_COLORS = {
	WARRIOR = { r = 0.78, g = 0.61, b = 0.43 }, MAGE = { r = 0.25, g = 0.78, b = 0.92 }, DRUID = { r = 1, g = 0.49, b = 0.04 }, HUNTER = { r = 0.67, g = 0.83, b = 0.45 },
	PRIEST = { r = 1, g = 1, b = 1 }, ROGUE = { r = 1, g = 0.96, b = 0.41 }, PALADIN = { r = 0.96, g = 0.55, b = 0.73 }, SHAMAN = { r = 0, g = 0.44, b = 0.87 }, WARLOCK = { r = 0.53, g = 0.53, b = 0.93 },
}

-- The chat window, as the game's XML and Lua build it (FloatingChatFrame.xml, ChatFrame.xml): a dock with two windows
-- (General, picked, and Combat Log) and their tabs. Each window is in the LOW layer at level 5, takes no click
-- itself, and is raised over everything in its layer whenever something of it is clicked. It holds:
--   a click-anywhere button over all of it, one level under it, shown in the "IM" chat style (the game's default)
--     while the window is not the one last typed in: it takes every click on the window and makes it that one;
--   its lines in their holder, a link in one of them: the link takes its click whether the lines are seen or not;
--   its font: the game keeps the font and the size picked for a chat window on the window itself (GetFont and
--     SetFont; the chat's own Font Size menu reads and writes them). Arial Narrow at 14 until the test changes it.
-- The tabs are in the MEDIUM layer. A click on a tab goes through the game's FCF_Tab_OnClick, looked up by name at
-- the click as the game's XML does.
local dock = CreateFrame("Frame", "GeneralDockManager", UIParent)
dock:SetFrameStrata("LOW")
GENERAL_CHAT_DOCK = dock
IM, LAST_ACTIVE, CHAT_CLICKS, LINK_CLICKS = true, nil, 0, 0
CHATS = {}
CHAT_FONT = { "Fonts\\ARIALN.TTF", 14, "" }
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
	function f:GetFont() return CHAT_FONT[1], CHAT_FONT[2], CHAT_FONT[3] end
	function f:SetFont(file, size, flags) CHAT_FONT = { file, size, flags } end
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
DATA, SESSIONS, BY_ID = {}, {}, {}
local function sec(v) if COMBAT then return SECRET(v) end return v end
local function session(list)
	local sources, max, total = {}, 0, 0
	for i, s in ipairs(list) do
		max = math.max(max, s[3]) total = total + s[3]
		sources[i] = { name = sec(s[1]), classFilename = s[2], totalAmount = sec(s[3]), amountPerSecond = s[4] and sec(s[4]) or nil, isLocalPlayer = s[5] or false, sourceGUID = sec("Player-" .. i) }
	end
	return { combatSources = sources, maxAmount = sec(max), totalAmount = sec(total), durationSeconds = sec(60) }
end
if not NONE then
	C_DamageMeter = {
		IsDamageMeterAvailable = function() return AVAILABLE, AVAILABLE and "" or "Not kept in this place." end,
		GetCombatSessionFromType = function(sessionType, meterType)
			if issecretvalue(sessionType) or issecretvalue(meterType) or type(sessionType) ~= "number" or type(meterType) ~= "number" then error("GetCombatSessionFromType: bad arguments", 2) end
			ASKED = { sessionType, meterType }
			return session(DATA[meterType] and DATA[meterType][sessionType] or {})
		end,
		-- The fights the game has kept since the last reset (SESSIONS: { number, name, seconds }), and one of them by
		-- its number: a number the game does not have is an error, as in game.
		GetAvailableCombatSessions = function()
			local out = {}
			for i, s in ipairs(SESSIONS) do out[i] = { sessionID = s[1], name = s[2], durationSeconds = s[3] } end
			return out
		end,
		GetCombatSessionFromID = function(sessionID, meterType)
			if issecretvalue(sessionID) or issecretvalue(meterType) or type(sessionID) ~= "number" or type(meterType) ~= "number" then error("GetCombatSessionFromID: bad arguments", 2) end
			local kept = false
			for _, s in ipairs(SESSIONS) do kept = kept or s[1] == sessionID end
			if not kept then error("GetCombatSessionFromID: the game has no fight " .. sessionID, 2) end
			ASKED, ASKED_ID = nil, { sessionID, meterType }
			return session(BY_ID[meterType] and BY_ID[meterType][sessionID] or {})
		end,
		ResetAllCombatSessions = function() RESETS = RESETS + 1 DATA, SESSIONS, BY_ID = {}, {}, {} FIRE("DAMAGE_METER_RESET") end,
	}
end
-- The game's own word for a fight it gave no name: only where the game's menus are.
if not PLAIN then DAMAGE_METER_COMBAT_NUMBER = "Combat %d" end
-- The game's menus and dropdown buttons are the fake game's (fake/game.lua). The plain client has neither, nor the
-- game's templates.
if PLAIN then MenuUtil, NO_DROPDOWNS, NO_TEMPLATES = nil, true, true end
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
	-- The top line: three pieces of text. What is counted and which fights are the game's dropdown buttons, bare; on
	-- the plain client, words that a click moves to the next choice.
	local function shown(which) return which.label:GetText() end
	local function resetText() return f.reset.label:GetText() end
	-- A choice in the top line: picked in the dropdown button's menu, or the word clicked round to it.
	local function choose(which, text)
		if PLAIN then
			for _ = 1, 6 do
				if shown(which) == text then return end
				CLICK(which)
			end
			error("the word never came to " .. text, 2)
		end
		CLICK(which)
		if MENU_OWNER ~= which then error("the press did not open the button's menu", 2) end
		MENU_PICK(text)
	end
	eq("the top line: what is counted", shown(f.what), "Damage Done")
	eq("and which fights", shown(f.when), "Current")
	eq("and Reset", resetText(), "Reset")
	if not PLAIN then
		check("what is counted is one of the game's dropdown buttons", f.what.intrinsic == "DropdownButton" and f.dropdowns)
		check("and so is which fights", f.when.intrinsic == "DropdownButton")
		check("each with a chevron after its text", f.what.chevron:IsVisible() and f.what.chevron:GetLeft() >= f.what.label:GetRight() and f.when.chevron:GetLeft() >= f.when.label:GetRight())
		check("neither takes the wheel from the list", not f.what:IsMouseWheelEnabled() and not f.when:IsMouseWheelEnabled())
		check("Reset is a plain button, with no chevron", f.reset.intrinsic == nil and f.reset.chevron == nil)
		local n = 0
		for _, region in ipairs({ f.what:GetRegions() }) do n = n + 1 end
		eq("a dropdown button is its text and its chevron: no box, no other art", n, 2)
	end
	local pieces = { f.what, f.when, f.reset }
	for i, piece in ipairs(pieces) do
		local pl, pb, pw, ph = RECT(piece)
		check("top line piece " .. i .. " inside the meter", pl >= l and pl + pw <= l + w and pb >= b and pb + ph <= b + h)
		check("top line piece " .. i .. " under the chat's tabs", pb + ph < t1:GetBottom(), pb + ph)
		check("top line piece " .. i .. " holds its text", not piece.label:IsTruncated() and piece.label:GetRight() <= pl + pw and (not piece.chevron or piece.chevron:GetRight() <= pl + pw))
		if pieces[i + 1] then check("top line piece " .. i .. " clear of the next", pl + pw < pieces[i + 1]:GetLeft(), pl + pw) end
		local pfile, psize, pflags = piece.label:GetFont()
		check("top line piece " .. i .. " written like the lines", pfile == CHAT_FONT[1] and psize == 14 and pflags == "OUTLINE", psize)
	end
	local function colour(fs) local tr, tg, tb = fs:GetTextColor() return string.format("%.2f %.2f %.2f", tr, tg, tb) end
	eq("what is counted in gold", colour(f.what.label), "1.00 0.82 0.00")
	eq("Reset quieter", colour(f.reset.label), "0.72 0.72 0.72")
	OVER(f.what)
	eq("white under the mouse", colour(f.what.label), "1.00 1.00 1.00")
	OVER(nil)
	eq("gold again after", colour(f.what.label), "1.00 0.82 0.00")

	-- Out of a fight: plain numbers.
	DATA[T.DamageDone] = { [S.Current] = { { "Rani", "WARRIOR", 146000, 205.1 }, { "Tester", "DRUID", 99315, 138.9, true }, { "Pet", nil, 1500, 2 } } }
	ADVANCE(0.5, 0.1)
	local function rows() local out = {} for _, c in ipairs({ f:GetChildren() }) do if c.bar and c:IsVisible() then out[#out + 1] = c end end table.sort(out, function(x, y) return x:GetTop() > y:GetTop() end) return out end
	local r = rows()
	eq("three lines", #r, 3)
	eq("in the game's order, numbered", r[1].rank:GetText() .. " " .. r[1].name:GetText(), "1. Rani")
	-- Written in the chat window's font at the chat's size (14 here), outlined; a line as tall as that and 7.
	for _, key in ipairs({ "rank", "name", "value" }) do
		local file, size, flags = r[1][key]:GetFont()
		eq("the " .. key .. " in the chat's font", file, CHAT_FONT[1])
		eq("the " .. key .. " at the chat's size", size, 14)
		eq("the " .. key .. " outlined", flags, "OUTLINE")
	end
	eq("a line as tall as its text and a little", r[1]:GetHeight(), 21)
	-- Each line is a bar as tall and as wide as the line, its texts on it.
	for i, row in ipairs(r) do
		local bl, bb, bw, bh = RECT(row.bar)
		local rl, rb, rw, rh = RECT(row)
		check("line " .. i .. ": the bar fills the line", bl == rl and bb == rb and bw == rw and bh == rh)
		for _, key in ipairs({ "rank", "name", "value" }) do
			check("line " .. i .. ": the " .. key .. " inside the line", row[key]:GetTop() <= row:GetTop() and row[key]:GetBottom() >= row:GetBottom() and row[key]:GetLeft() >= rl and row[key]:GetRight() <= rl + rw)
		end
	end
	check("the first line under the top line", r[1]:GetTop() < f.what:GetBottom() and r[1]:GetTop() < f.reset:GetBottom(), r[1]:GetTop())
	check("the number's column before the name", r[1].rank:GetRight() <= r[1].name:GetLeft() and r[1].rank:GetLeft() >= r[1]:GetLeft())
	eq("the total and the amount a second, as the game writes them", r[1].value:GetText(), "146 K (205.1)")
	eq("smaller totals in full", r[2].value:GetText(), "99315 (138.9)")
	local lo, hi = r[2].bar:GetMinMaxValues()
	check("the bar: its amount against the largest", lo == 0 and hi == 146000 and r[2].bar:GetValue() == 99315)
	-- The warrior's own colour (0.78, 0.61, 0.43), a little darker (0.62 of it) and seen through a little.
	local cr, cg, cb, ca = r[1].bar:GetStatusBarColor()
	check("the bar in the class's own colour, a little darker", math.abs(cr - 0.4836) < 0.001 and math.abs(cg - 0.3782) < 0.001 and math.abs(cb - 0.2666) < 0.001, cr .. " " .. cg .. " " .. cb)
	eq("and seen through a little", ca, 0.92)
	-- Over the bar and its track, under the texts: the shade, black, strongest at the bottom and gone at the top.
	local order = { BACKGROUND = 1, BORDER = 2, ARTWORK = 3, OVERLAY = 4 }
	for i, row in ipairs(r) do
		check("line " .. i .. ": has a shade", row.shade ~= nil)
	end
	for i, row in ipairs(r[1].shade and r or {}) do
		local sl, sb, sw, sh = RECT(row.shade)
		local rl, rb, rw, rh = RECT(row)
		check("line " .. i .. ": the shade over the whole line", row.shade:IsVisible() and sl == rl and sb == rb and sw == rw and sh == rh)
		local way, low, high = GRADIENT(row.shade)
		eq("line " .. i .. ": the shade runs from the bottom up", way, "VERTICAL")
		check("line " .. i .. ": black, 0.4 strong at the bottom", low and low[1] == 0 and low[2] == 0 and low[3] == 0 and low[4] == 0.4, low and low[4])
		check("line " .. i .. ": gone at the top", high and high[1] == 0 and high[2] == 0 and high[3] == 0 and high[4] == 0, high and high[4])
		local fillLayer, shadeLayer = (row.bar:GetStatusBarTexture():GetDrawLayer()), (row.shade:GetDrawLayer())
		check("line " .. i .. ": the shade over the bar's fill", order[shadeLayer] > order[fillLayer], shadeLayer .. " over " .. fillLayer)
		for _, key in ipairs({ "rank", "name", "value" }) do
			local textLayer = (row[key]:GetDrawLayer())
			check("line " .. i .. ": the shade under the " .. key, order[textLayer] > order[shadeLayer], textLayer .. " over " .. shadeLayer)
		end
	end
	cr, cg = r[3].bar:GetStatusBarColor()
	check("grey for what has no class", cr == cg)
	local function gold(fs) return colour(fs) == "1.00 0.82 0.00" end
	check("your own line stands out: its number in gold", gold(r[2].rank) and not gold(r[1].rank))
	eq("the other numbers in grey", colour(r[1].rank), "0.72 0.72 0.72")
	eq("names in white", colour(r[1].name), "1.00 1.00 1.00")
	eq("amounts in white too", colour(r[1].value), "1.00 1.00 1.00")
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
	check("your own line still stands out", gold(r[2].rank) and not gold(r[1].rank))
	check("no error was raised", #PRINTS == 0, PRINTS[1])
	DUMPS["meter-fight"] = DUMP(UIParent)
	-- A kind with no amount a second: the total alone.
	DATA[T.Interrupts] = { [S.Current] = { { "Rani", "WARRIOR", 3 }, { "Tester", "DRUID", 1, nil, true } } }
	check("the top line is clear of the chat's tabs", f.what:GetTop() < t1:GetBottom() and f.reset:GetTop() < tab:GetBottom(), f.what:GetTop() .. " under " .. t1:GetBottom())
	if PLAIN then
		CLICK(f.what) CLICK(f.what) CLICK(f.what)
		eq("three clicks on: interrupts", shown(f.what), "Interrupts")
	else
		-- What is counted, from the dropdown button: a press opens its menu, the choices as radios, the one in use
		-- ticked; a pick closes the menu, the button writes it and the meter asks the game for it.
		check("no menu is open", MENU == nil and not f.what:IsMenuOpen())
		CLICK(f.what)
		check("a press on the button opens its menu", MENU ~= nil and MENU_OWNER == f.what and f.what:IsMenuOpen())
		local names = {}
		for _, e in ipairs(MENU.items) do names[#names + 1] = (e.kind == "radio" and "" or e.kind .. ":") .. tostring(e.text) end
		eq("the five things counted, as radios", table.concat(names, ", "), "Damage Done, Healing Done, Damage Taken, Interrupts, Dispels")
		check("the one in use is the one ticked", MENU_FIND("Damage Done").isSelected("damage") and not MENU_FIND("Interrupts").isSelected("interrupts"))
		CLICK(f.what)
		check("a second press closes it, nothing chosen", MENU == nil and not f.what:IsMenuOpen() and shown(f.what) == "Damage Done")
		CLICK(f.what)
		CLICK(f.when)
		check("a press on the other button closes the first's menu and opens its own", MENU_OWNER == f.when and not f.what:IsMenuOpen() and f.when:IsMenuOpen())
		eq("this fight or all of them, as radios", #MENU.items == 2 and MENU.items[1].kind == "radio" and MENU.items[1].text .. ", " .. MENU.items[2].text, "Current, Overall")
		CLICK(f.when)
		CLICK(f.what)
		MENU_PICK("Interrupts")
		check("a pick closes the menu", MENU == nil and not f.what:IsMenuOpen())
		eq("the button writes what was picked", shown(f.what), "Interrupts")
		eq("the meter asks the game for it", ASKED[2], T.Interrupts)
	end
	r = rows()
	eq("a count, with no amount a second", REVEAL(r[1].value:GetText()), "3")
	if PLAIN then
		CLICK(f.what, "RightButton")
		eq("a right-click goes back one", shown(f.what), "Damage Taken")
	else
		choose(f.what, "Damage Taken")
		eq("another pick", shown(f.what), "Damage Taken")
	end
	check("nothing counted of that: it says so", f.note:IsVisible())
	local nfile, nsize, nflags = f.note:GetFont()
	check("the note is written like the lines", nfile == CHAT_FONT[1] and nsize == 14 and nflags == "OUTLINE", nfile .. " " .. nsize .. " " .. nflags)
	choose(f.what, "Damage Done")
	eq("back to the first", shown(f.what), "Damage Done")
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

	-- The size of the chat's text changed (the chat's own Font Size menu writes it on the window): the meter's lines
	-- are written at that size the next time it is opened, taller or shorter with it.
	local function reopenAt(size)
		CLICK(t1)
		c1:SetFont(CHAT_FONT[1], size, "")
		CLICK(tab)
		return rows()
	end
	-- The top line at any size: its pieces inside the meter, clear of each other, over the first line.
	local function topLine(tag, size)
		local fl, fb, fw, fh = RECT(f)
		for i, piece in ipairs(pieces) do
			local pl, pb, pw, ph = RECT(piece)
			eq(tag .. ": top line piece " .. i .. " written at", select(2, piece.label:GetFont()), size)
			check(tag .. ": top line piece " .. i .. " inside the meter", pl >= fl and pl + pw <= fl + fw and pb >= fb and pb + ph <= fb + fh)
			check(tag .. ": top line piece " .. i .. " holds its text", not piece.label:IsTruncated() and piece.label:GetRight() <= pl + pw and (not piece.chevron or piece.chevron:GetRight() <= pl + pw))
			check(tag .. ": top line piece " .. i .. " as tall as its text and more", ph >= size + 2, ph)
			if pieces[i + 1] then check(tag .. ": top line piece " .. i .. " clear of the next", pl + pw < pieces[i + 1]:GetLeft()) end
			check(tag .. ": the first line under top line piece " .. i, rows()[1]:GetTop() <= pb, rows()[1]:GetTop() .. " under " .. pb)
		end
	end
	topLine("at 14", 14)
	eq("one line under the other, a gap between them", r[1]:GetBottom() - r[2]:GetTop(), 2)
	-- A chat with larger text: the meter's stops at 15 (the top line's at 14), and as many lines fit.
	r = reopenAt(18)
	topLine("at 18", 14)
	eq("the chat's text at 18: the names stop at 15", select(2, r[1].name:GetFont()), 15)
	eq("and the amounts", select(2, r[1].value:GetFont()), 15)
	eq("a line of 15 is 22 tall", r[1]:GetHeight(), 22)
	eq("still one under the other, the same gap between them", r[1]:GetBottom() - r[2]:GetTop(), 2)
	eq("as many of them fit", #r, room)
	eq("your own line still takes the last place", r[#r].name:GetText(), "Tester")
	for _, row in ipairs(r) do
		local rl, rb, rw, rh = RECT(row)
		check("at 18: each line inside the meter", rl >= l and rl + rw <= l + w and rb >= b and rb + rh <= b + h)
		check("at 18: its name not cut short", not row.name:IsTruncated())
		check("at 18: the number's column holds the number", row.rank:GetStringWidth() <= row.rank:GetWidth(), row.rank:GetText())
		eq("at 18: its amount in white", colour(row.value), "1.00 1.00 1.00")
		local sl, sb, sw, sh
		if row.shade then sl, sb, sw, sh = RECT(row.shade) end
		check("at 18: its shade still over the whole line", sl == rl and sb == rb and sw == rw and sh == rh)
	end
	r = reopenAt(40)
	eq("far larger still: 15", select(2, r[1].name:GetFont()), 15)
	-- A chat with smaller text: the meter follows it down, to 12 at the least. One more line fits, and it is made
	-- here on a client that cannot draw a gradient: that line has no shade to show and a flat bar, no error.
	local makeColor = CreateColor
	CreateColor = nil
	r = reopenAt(12)
	CreateColor = makeColor
	eq("the chat's text at 12: so are the names", select(2, r[1].name:GetFont()), 12)
	eq("a line of 12 is 19 tall", r[1]:GetHeight(), 19)
	topLine("at 12", 12)
	check("more lines fit", #r > room, #r)
	local last, first = r[#r].shade, r[1].shade
	check("without the game's gradients: the new line's shade is unseen", last ~= nil and GRADIENT(last) == nil and select(4, last:GetVertexColor()) == 0)
	check("the lines made before keep theirs", first ~= nil and GRADIENT(first) == "VERTICAL")
	for _, row in ipairs(r) do
		check("at 12: the number's column holds the number", row.rank:GetStringWidth() <= row.rank:GetWidth(), row.rank:GetText())
		check("at 12: its name not cut short", not row.name:IsTruncated())
	end
	r = reopenAt(8)
	eq("far smaller still: 12", select(2, r[1].name:GetFont()), 12)
	topLine("at 8", 12)
	-- A chat window that gives no font: the game's own outlined numbers', which its own meter is written in.
	CLICK(t1)
	local getFont = c1.GetFont
	c1.GetFont = nil
	CLICK(tab)
	r = rows()
	local ffile, fsize, fflags = r[1].name:GetFont()
	check("no font from the chat: the game's outlined numbers'", r[1].name:GetFontObject() == NumberFontNormal and fsize == 14 and fflags == "OUTLINE" and r[1]:GetHeight() == 21, fsize)
	c1.GetFont = getFont
	r = reopenAt(14)
	eq("and at 14 again", select(2, r[1].name:GetFont()), 14)
	eq("as many lines as before", #r, room)
	DUMPS["meter-many"] = DUMP(UIParent)

	-- White text is read on every class's bar: it is outlined, and the bar is the class's own colour a little darker
	-- under the shade, so that where the text stands (the middle of the bar, under half the shade) white stands out
	-- on it by 3 to 1 at the least, the lightest classes (white, yellow) included.
	local function lum(cr, cg, cb)
		local function lin(c) if c <= 0.03928 then return c / 12.92 end return ((c + 0.055) / 1.055) ^ 2.4 end
		return 0.2126 * lin(cr) + 0.7152 * lin(cg) + 0.0722 * lin(cb)
	end
	local classes = {}
	for class in pairs(RAID_CLASS_COLORS) do classes[#classes + 1] = class end
	table.sort(classes)
	for _, class in ipairs(classes) do
		DATA[T.DamageDone][S.Current] = { { "One", class, 1000, 10 } }
		ADVANCE(0.5, 0.1)
		local row = rows()[1]
		local br, bg, bb = row.bar:GetStatusBarColor()
		local c = RAID_CLASS_COLORS[class]
		check(class .. ": the bar is the class's own colour, a little darker", math.abs(br - c.r * 0.62) < 0.001 and math.abs(bg - c.g * 0.62) < 0.001 and math.abs(bb - c.b * 0.62) < 0.001)
		local low
		if row.shade then low = select(2, GRADIENT(row.shade)) end
		local mid = 1 - (low and low[4] or 0) / 2
		check(class .. ": white reads on its bar", 1.05 / (lum(br * mid, bg * mid, bb * mid) + 0.05) >= 3, 1.05 / (lum(br * mid, bg * mid, bb * mid) + 0.05))
		check(class .. ": its texts are outlined", select(3, row.name:GetFont()) == "OUTLINE" and select(3, row.value:GetFont()) == "OUTLINE")
		eq(class .. ": its name in white", colour(row.name), "1.00 1.00 1.00")
	end
	DATA[T.DamageDone][S.Current] = many
	ADVANCE(0.5, 0.1)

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
	choose(f.what, "Healing Done")
	eq("a choice made over a raised chat window with its click-anywhere button up", shown(f.what), "Healing Done")
	choose(f.what, "Damage Done")
	eq("and made back", shown(f.what), "Damage Done")
	eq("the chat behind took no click", CHAT_CLICKS, was)
	eq("nor did its links", LINK_CLICKS, 2)
	for i, piece in ipairs({ f.what, f.when, f.reset }) do
		local wx, wy = piece:GetCenter()
		eq("top line piece " .. i .. " is the top-most thing where it stands", TOPMOST(wx, wy), piece)
	end
	LAST_ACTIVE = c1
	UPDATE_ANY()

	-- All the fights; a reset takes two clicks.
	DATA[T.DamageDone][S.Overall] = { { "Tester", "DRUID", 500000, 99, true } }
	choose(f.when, "Overall")
	eq("which fights: all of them", shown(f.when), "Overall")
	eq("asked of the game", ASKED[1], S.Overall)
	eq("and drawn", rows()[1].value:GetText(), "500 K (99)")
	choose(f.when, "Current")
	eq("and back to this fight", shown(f.when), "Current")

	-- The fights the game has kept since the last reset: after this fight and all of them, newest first, each by the
	-- game's name for it (its number where the game gave none) and how long it lasted. One picked is asked of the
	-- game by its number, and its name stands in the top line, cut to the room the line has.
	local LONG = "Kathris the Haunted, the Council of Thorns and a Name Far Too Long for the Line"
	SESSIONS = { { 1, "Defias Pillager", 42 }, { 2, "", 75.4 }, { 3, LONG, 251 } }
	BY_ID = {
		[T.DamageDone] = { [1] = { { "Tester", "DRUID", 1200, 28, true }, { "Mage", "MAGE", 900, 21 } }, [3] = { { "Tester", "DRUID", 64000, 255, true } } },
		[T.HealingDone] = { [1] = { { "Priest", "PRIEST", 700, 16 } } },
	}
	local second = PLAIN and "Fight 2" or "Combat 2"
	if PLAIN then
		local seen = {}
		for i = 1, 5 do CLICK(f.when) seen[i] = shown(f.when):sub(1, 12) end
		eq("the word moves on through all of them and the kept fights, newest first, and round", table.concat(seen, " | "), "Overall | Kathris the  | Fight 2 | Defias Pilla | Current")
		CLICK(f.when, "RightButton")
		eq("a right-click moves it back", shown(f.when), "Defias Pillager")
	else
		CLICK(f.when)
		local names = {}
		for _, e in ipairs(MENU.items) do names[#names + 1] = e.kind == "radio" and e.text or e.kind end
		eq("the kept fights after the two, newest first, with how long each lasted", table.concat(names, " | "), "Current | Overall | divider | " .. LONG .. "  4:11 | Combat 2  1:15 | Defias Pillager  0:42")
		check("this fight is the one ticked", MENU_FIND("Current").isSelected(false) and not MENU_FIND("Overall").isSelected(true) and not MENU_FIND("Defias Pillager  0:42").isSelected(1))
		MENU_PICK("Defias Pillager  0:42")
		check("a pick closes the menu", MENU == nil)
		CLICK(f.when)
		check("and is the one ticked after", MENU_FIND("Defias Pillager  0:42").isSelected(1) and not MENU_FIND("Current").isSelected(false) and not MENU_FIND("Overall").isSelected(true))
		CLOSE_MENUS()
	end
	eq("which fights: the kept fight's name", shown(f.when), "Defias Pillager")
	check("asked of the game by its number", ASKED == nil and ASKED_ID[1] == 1 and ASKED_ID[2] == T.DamageDone, ASKED_ID and (ASKED_ID[1] .. "/" .. ASKED_ID[2]))
	eq("its lines are drawn", #rows(), 2)
	check("your own first, as the game gave them", rows()[1].name:GetText() == "Tester" and rows()[2].name:GetText() == "Mage", rows()[1].name:GetText())
	choose(f.what, "Healing Done")
	check("what is counted changes within that fight", ASKED == nil and ASKED_ID[1] == 1 and ASKED_ID[2] == T.HealingDone and rows()[1].name:GetText() == "Priest")
	choose(f.what, "Damage Done")
	if PLAIN then CLICK(f.when, "RightButton") else choose(f.when, second .. "  1:15") end
	eq("a fight the game gave no name is called by its number", shown(f.when), second)
	check("a fight with nothing of what is counted says so", f.note:IsVisible() and f.note:GetText() == "Nothing of that in this fight." and #rows() == 0, f.note:GetText())
	if PLAIN then CLICK(f.when, "RightButton") else choose(f.when, LONG .. "  4:11") end
	check("a long name is cut", shown(f.when):sub(-3) == "..." and shown(f.when):sub(1, 12) == LONG:sub(1, 12), shown(f.when))
	check("to the room between what is counted and Reset", f.when:GetLeft() > f.what:GetRight() and f.when:GetRight() < f.reset:GetLeft(), f.when:GetRight() .. " against " .. f.reset:GetLeft())
	eq("and its lines are drawn", #rows(), 1)
	-- The game forgets the fight shown (it keeps only so many): the meter goes back to this fight.
	SESSIONS = { SESSIONS[1], SESSIONS[2] }
	ADVANCE(0.6, 0.1)
	eq("a fight the game no longer has gives way to this fight", shown(f.when), "Current")
	check("which is asked of the game again", ASKED and ASKED[1] == S.Current)
	-- A reset from elsewhere (the game's own meter window) forgets the fight shown too.
	if PLAIN then CLICK(f.when, "RightButton") else choose(f.when, "Defias Pillager  0:42") end
	eq("a kept fight shown", shown(f.when), "Defias Pillager")
	SESSIONS, BY_ID = {}, {}
	FIRE("DAMAGE_METER_RESET")
	eq("a reset elsewhere brings this fight back", shown(f.when), "Current")
	-- A client whose meter keeps no list of fights: the two choices, as before.
	local list = C_DamageMeter.GetAvailableCombatSessions
	C_DamageMeter.GetAvailableCombatSessions = nil
	SESSIONS = { { 7, "Hogger", 30 } }
	if PLAIN then
		CLICK(f.when) CLICK(f.when)
		eq("no list of fights in the client: the word goes round the two", shown(f.when), "Current")
	else
		CLICK(f.when)
		eq("no list of fights in the client: the two choices", #MENU.items, 2)
		CLOSE_MENUS()
	end
	C_DamageMeter.GetAvailableCombatSessions = list
	SESSIONS = {}
	CLICK(f.reset)
	eq("Reset asks first", resetText(), "Reset?")
	eq("in a warmer colour", colour(f.reset.label), "1.00 0.50 0.35")
	eq("and resets nothing yet", RESETS, 0)
	ADVANCE(4, 0.5)
	eq("left alone, it stands down", resetText(), "Reset")
	eq("quiet again", colour(f.reset.label), "0.72 0.72 0.72")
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
		check("a choice closes the menu and shows the meter", MENU == nil and M.Shown())
		eq("the dropdown button writes what was chosen there", shown(f.what), "Healing Done")
		eq("asked of the game", ASKED[2], T.HealingDone)
		CLICK(tab, "RightButton")
		MENU_PICK("Overall")
		eq("all the fights, from the menu: written by the other button", shown(f.when), "Overall")
		eq("asked of the game too", ASKED[1], S.Overall)
		CLICK(f.what)
		check("the button's own menu ticks what the tab's menu chose", MENU_FIND("Healing Done").isSelected("healing") and not MENU_FIND("Damage Done").isSelected("damage"))
		CLICK(f.what)
		CLICK(tab, "RightButton")
		MENU_PICK("Current")
		CLICK(tab, "RightButton")
		MENU_PICK("Damage Done")
		eq("and back", shown(f.what) .. "/" .. shown(f.when), "Damage Done/Current")
		local resets = RESETS
		CLICK(tab, "RightButton")
		local sub = MENU_FIND("Reset")
		check("Reset is a step of its own", sub and sub.callback == nil and #sub.items == 1)
		MENU_PICK("Reset")
		check("which leaves the menu open", MENU ~= nil and RESETS == resets)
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
