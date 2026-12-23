#!/usr/bin/env node
// Tests the add-on's damage meter (UI/Meter.lua) in a Lua VM (fengari) against the strict fake game (fake/game.lua)
// with a copy of the chat window (its dock, two windows, their tabs and the lines they hold) and of the game's meter
// (C_DamageMeter): fights that begin, change and end as the game says so in its three events, the list of fights it
// keeps, a fighter's abilities, and how long a fight has lasted. In a fight the fake hands every number over as a
// secret value, which fails on any arithmetic, comparison or joining by add-on code, as in game: the meter must draw
// them without reading them. Between two fights the fake answers a question about its "current" fight with all the
// fights together, as the game was seen to: the meter must never draw that under "Current".
// The test checks the tab's place and looks, that the chat's own windows are not added to, the lines drawn out of and
// in a fight (the look: the chat's own font, white with a thin outline, never larger than 15 however large the chat's
// text is, on bars in the class's own colour, a little darker, under a shade that gives them depth, a gap between
// them, and white read on whatever the class), your own line kept in sight, the top line (what is counted and which
// fights: the game's dropdown buttons bare of their art, words that a click moves on where the client has no such
// button; how long the fight lasted; Reset), a fighter's abilities on a click, and that any chat tab brings the chat
// back.
// Report: the list shown, posted to chat through a copy of the game's own call for it, which takes from an add-on
// only text it can read, 255 bytes of it, and a line of say out in the world only in a click or a typed command.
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
function UnitName(unit) if unit == "target" then if TARGET then return TARGET.name, TARGET.realm end return nil end return "Tester" end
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

-- The game's meter. Fights are numbered: BY_ID[kind][number] holds a fight's lines ({ name, class, total, a second,
-- yours, creature number, death's recap number, seconds into the fight at death }), SESSIONS the fights the game lists
-- ({ number, name, seconds }), DATA[kind][Overall] all the fights together, SPELLS[kind][fighter] a fighter's abilities
-- ({ spell, total, a second, pet, other unit }; a key "<number>:<fighter>" is one fight's).
-- LIVE is the fight being fought. In a fight every amount is a secret value (and with PVP on, names and GUIDs too).
-- What the game answers about its "current" fight while none is fought is AFTER: "overall" (all the fights together,
-- as was seen in game), "empty" or "last". FILE_LIVE: the fight being fought is in the game's list while it is fought.
COMBAT, AVAILABLE, RESETS = false, true, 0
DATA, SESSIONS, BY_ID, SPELLS = {}, {}, {}, {}
LIVE, LAST, ELAPSED, PENDING, LIVE_NAME = nil, nil, nil, nil, nil
AFTER, FILE_LIVE, PVP = "overall", true, false
CALLS = { current = 0, overall = 0, id = 0, source = 0 }
RECAPS = {}
SPELL_NAMES = { [6603] = "Auto Attack", [78] = "Heroic Strike", [1680] = "Whirlwind", [5176] = "Wrath", [8921] = "Moonfire", [16827] = "Claw", [133] = "Fireball" }
local GIVEN = setmetatable({}, { __mode = "k" }) -- the secret values the game handed out
local function sec(v) if COMBAT then local x = SECRET(v) GIVEN[x] = true return x end return v end
local function named(v) if COMBAT and PVP then return sec(v) end return v end
local function session(list)
	local sources, max, total = {}, 0, 0
	for i, s in ipairs(list) do
		max = math.max(max, s[3]) total = total + s[3]
		sources[i] = {
			name = named(s[1]), classFilename = s[2] or "", totalAmount = sec(s[3]), amountPerSecond = s[4] and sec(s[4]) or nil, isLocalPlayer = s[5] or false,
			sourceGUID = s[6] == nil and named("Player-" .. s[1]) or nil, sourceCreatureID = s[6] and sec(s[6]) or nil,
			deathRecapID = s[7] or 0, deathTimeSeconds = s[8] and sec(s[8]) or nil,
		}
	end
	return { combatSources = sources, maxAmount = sec(max), totalAmount = sec(total), durationSeconds = sec(60) }
end
local function listed(id) for _, s in ipairs(SESSIONS) do if s[1] == id then return true end end return false end
local function plainNumbers(what, ...)
	for i = 1, select("#", ...) do
		local v = select(i, ...)
		if issecretvalue(v) or type(v) ~= "number" then error(what .. ": bad arguments", 3) end
	end
end
-- A fighter's abilities. The fighter is named by what a line carried: a plain value, or the very secret value the game
-- handed out; any other secret value is refused, as in game.
local function source(where, meterType, guid, creatureID)
	for _, a in ipairs({ guid, creatureID }) do
		if issecretvalue(a) and not GIVEN[a] then error("the game takes back only the secret values it gave", 3) end
	end
	local g, c = REVEAL(guid), REVEAL(creatureID)
	local key = g and g:gsub("^Player%-", "") or ("creature " .. tostring(c))
	local of = SPELLS[meterType] or {}
	local list = of[where .. ":" .. key] or of[key] or {}
	local spells, max, total = {}, 0, 0
	for i, sp in ipairs(list) do
		max = math.max(max, sp[2]) total = total + sp[2]
		spells[i] = {
			spellID = sec(sp[1]), totalAmount = sec(sp[2]), amountPerSecond = sp[3] and sec(sp[3]) or nil, creatureName = sec(sp[4] or ""), overkillAmount = sec(0), isAvoidable = false, isDeadly = false,
			combatSpellDetails = { unitName = sec(sp[5] or ""), unitClassFilename = "", classification = "", isPet = false, isMob = false, amount = sec(sp[2]), specIconID = sec(0) },
		}
	end
	CALLS.source = CALLS.source + 1
	SOURCE_ASKED = { where, meterType, key }
	return { combatSpells = spells, maxAmount = sec(max), totalAmount = sec(total) }
end
if not NONE then
	local S = Enum.DamageMeterSessionType
	C_DamageMeter = {
		IsDamageMeterAvailable = function() return AVAILABLE, AVAILABLE and "" or "Not kept in this place." end,
		GetCombatSessionFromType = function(sessionType, meterType)
			plainNumbers("GetCombatSessionFromType", sessionType, meterType)
			TYPE_ASKED = { sessionType, meterType }
			if sessionType == S.Overall then
				CALLS.overall = CALLS.overall + 1
				return session(DATA[meterType] and DATA[meterType][S.Overall] or {})
			end
			CALLS.current = CALLS.current + 1
			if LIVE then return session(BY_ID[meterType] and BY_ID[meterType][LIVE] or {}) end
			if AFTER == "overall" then return session(DATA[meterType] and DATA[meterType][S.Overall] or {}) end
			if AFTER == "last" and LAST then return session(BY_ID[meterType] and BY_ID[meterType][LAST] or {}) end
			return session({})
		end,
		-- The fights the game lists, and one of them by its number: a number the game does not list is an error, as in
		-- game.
		GetAvailableCombatSessions = function()
			local out = {}
			for i, s in ipairs(SESSIONS) do out[i] = { sessionID = s[1], name = s[2], durationSeconds = s[3] } end
			return out
		end,
		GetCombatSessionFromID = function(sessionID, meterType)
			plainNumbers("GetCombatSessionFromID", sessionID, meterType)
			if not listed(sessionID) then error("GetCombatSessionFromID: the game has no fight " .. sessionID, 2) end
			CALLS.id = CALLS.id + 1
			ID_ASKED = { sessionID, meterType }
			return session(BY_ID[meterType] and BY_ID[meterType][sessionID] or {})
		end,
		GetCombatSessionSourceFromType = function(sessionType, meterType, guid, creatureID)
			plainNumbers("GetCombatSessionSourceFromType", sessionType, meterType)
			if sessionType == S.Overall then return source("overall", meterType, guid, creatureID) end
			if LIVE then return source(tostring(LIVE), meterType, guid, creatureID) end
			return source(AFTER == "overall" and "overall" or AFTER == "last" and tostring(LAST) or "none", meterType, guid, creatureID)
		end,
		GetCombatSessionSourceFromID = function(sessionID, meterType, guid, creatureID)
			plainNumbers("GetCombatSessionSourceFromID", sessionID, meterType)
			if not listed(sessionID) then error("GetCombatSessionSourceFromID: the game has no fight " .. sessionID, 2) end
			return source(tostring(sessionID), meterType, guid, creatureID)
		end,
		GetSessionDurationSeconds = function(sessionType)
			plainNumbers("GetSessionDurationSeconds", sessionType)
			if sessionType == S.Current and LIVE then return ELAPSED end
			return nil
		end,
		ResetAllCombatSessions = function() RESETS = RESETS + 1 DATA, SESSIONS, BY_ID = {}, {}, {} LIVE, LAST, PENDING = nil, nil, nil COMBAT = false FIRE("DAMAGE_METER_RESET") end,
	}
end
-- A fight begins; the game changes its numbers (it says so twice: once with no fight's number, for all the fights,
-- and once with the fight's own); the fight ends after so many seconds (filed false: the game lists it only when
-- FILE() says so).
function FIGHT(id, name)
	LIVE, LIVE_NAME, COMBAT, ELAPSED = id, name, true, 0
	if FILE_LIVE then SESSIONS[#SESSIONS + 1] = { id, name, nil } end
	FIRE("DAMAGE_METER_CURRENT_SESSION_UPDATED")
end
function HIT(meterType)
	meterType = meterType or Enum.DamageMeterType.DamageDone
	FIRE("DAMAGE_METER_COMBAT_SESSION_UPDATED", meterType, 0)
	FIRE("DAMAGE_METER_COMBAT_SESSION_UPDATED", meterType, LIVE)
end
function FIGHT_OVER(seconds, filed)
	local id = LIVE
	LAST, LIVE, COMBAT = id, nil, false
	if FILE_LIVE then
		for _, s in ipairs(SESSIONS) do if s[1] == id then s[3] = seconds end end
	elseif filed ~= false then
		SESSIONS[#SESSIONS + 1] = { id, LIVE_NAME, seconds }
	else
		PENDING = { id, LIVE_NAME, seconds }
	end
end
function FILE() if PENDING then SESSIONS[#SESSIONS + 1] = PENDING PENDING = nil end end
function UnitAffectingCombat() return COMBAT end
function InCombatLockdown() return COMBAT end

-- Chat, as the game takes a message from an add-on (C_ChatInfo.SendChatMessage; the old global is another name for it):
--   only text an add-on can read, at most 255 bytes of it, with no bar in it (a colour or a link the game did not
--   make) and no new line; a channel the game knows; a whisper needs someone to go to;
--   say, yell and the numbered channels, out in the world, only in a click or a typed command (HARDWARE): at any
--   other time the action is blocked, as it is for every channel while the game's chat lockdown is on (a boss fight,
--   a battleground). A blocked action sends nothing and raises no error in the add-on: the game says so itself.
-- SENT holds what went out, { message, channel, target }; BLOCKED counts the blocked actions. With CHAT_REFUSES the
-- call fails as any call of the game's can.
SENT, BLOCKED, CHAT_LOCKDOWN, HARDWARE, INDOORS, CHAT_REFUSES = {}, 0, false, false, false, false
local CHAT_TYPES = { SAY = true, YELL = true, EMOTE = true, PARTY = true, RAID = true, RAID_WARNING = true, INSTANCE_CHAT = true, GUILD = true, OFFICER = true, WHISPER = true, CHANNEL = true }
C_ChatInfo = {
	InChatMessagingLockdown = function() return CHAT_LOCKDOWN end,
	SendChatMessage = function(message, chatType, languageID, target)
		for _, v in ipairs({ message, chatType or false, languageID or false, target or false }) do
			if issecretvalue(v) then error("SendChatMessage does not take a secret value from add-on code", 2) end
		end
		if type(message) ~= "string" then error("bad argument #1 to 'SendChatMessage' (string expected, got " .. type(message) .. ")", 2) end
		chatType = chatType or "SAY"
		if not CHAT_TYPES[chatType] then error("SendChatMessage: no chat type " .. tostring(chatType), 2) end
		if #message > 255 then error("SendChatMessage: the message is " .. #message .. " bytes, more than 255", 2) end
		if message:find("|", 1, true) or message:find("\n", 1, true) then error("SendChatMessage: invalid escape code in chat message", 2) end
		if languageID ~= nil then error("SendChatMessage: the add-on names no language", 2) end
		if chatType == "WHISPER" and not (type(target) == "string" and target ~= "") then error("SendChatMessage: a whisper needs someone to go to", 2) end
		if chatType ~= "WHISPER" and chatType ~= "CHANNEL" and target ~= nil then error("SendChatMessage: " .. chatType .. " goes to nobody by name", 2) end
		if CHAT_REFUSES then error("SendChatMessage: refused", 2) end
		local world = (chatType == "SAY" or chatType == "YELL" or chatType == "CHANNEL") and not INDOORS
		if CHAT_LOCKDOWN or (world and not HARDWARE) then BLOCKED = BLOCKED + 1 return end
		SENT[#SENT + 1] = { message, chatType, target }
	end,
}
function SendChatMessage(message, chatType, languageID, target) C_ChatInfo.SendChatMessage(message, chatType, languageID, target) end
-- A click, a pick in a menu and a typed command are the player's own acts.
local click, pick = CLICK, MENU_PICK
local function act(fn, ...)
	local was = HARDWARE
	HARDWARE = true
	local r = table.pack(pcall(fn, ...))
	HARDWARE = was
	if not r[1] then error(r[2], 0) end
	return unpack(r, 2, r.n)
end
function CLICK(...) return act(click, ...) end
function MENU_PICK(...) return act(pick, ...) end
function COMMAND(text) return act(SlashCmdList.GRIMOIREFOREVER, text) end
-- The groups you are in (your own: GROUP, nil, "party" or "raid"; an instance's: INSTANCE_GROUP, the same), your
-- guild, and what you target ({ name, realm, player, friend, me }), as the game's calls answer.
GROUP, INSTANCE_GROUP, GUILDED, TARGET = nil, nil, false, nil
LE_PARTY_CATEGORY_HOME, LE_PARTY_CATEGORY_INSTANCE = 1, 2
local function group(category)
	if category == LE_PARTY_CATEGORY_HOME then return GROUP end
	if category == LE_PARTY_CATEGORY_INSTANCE then return INSTANCE_GROUP end
	return INSTANCE_GROUP or GROUP -- no kind named: the instance's when you are in one
end
function IsInGroup(category) return group(category) ~= nil end
function IsInRaid(category) return group(category) == "raid" end
function IsInGuild() return GUILDED end
function UnitExists(unit) return unit == "player" or (unit == "target" and TARGET ~= nil) end
function UnitIsPlayer(unit) return unit == "player" or (unit == "target" and TARGET ~= nil and TARGET.player == true) end
function UnitIsUnit(a, b) return a == b or (TARGET ~= nil and TARGET.me == true and (a == "target" or b == "target")) end
function UnitIsFriend(a, b) return TARGET == nil or TARGET.friend ~= false end
-- Where the game writes what cannot be done.
ERRORS = {}
UIErrorsFrame = { AddMessage = function(self, text, r, g, b) if self ~= UIErrorsFrame or type(text) ~= "string" then error("UIErrorsFrame:AddMessage(text)", 2) end ERRORS[#ERRORS + 1] = { text, r, g, b } end }
-- An ability's name and icon, for add-on code too: a secret number in, a secret answer out.
C_Spell = {
	GetSpellName = function(id) local n, s = REVEAL(id) local name = SPELL_NAMES[n] if name == nil then return nil end if s then local x = SECRET(name) GIVEN[x] = true return x end return name end,
	GetSpellTexture = function(id) local n, s = REVEAL(id) if SPELL_NAMES[n] == nil then return nil end if s then local x = SECRET(130000 + n) GIVEN[x] = true return x end return 130000 + n end,
}
function OpenDeathRecapUI(id) RECAPS[#RECAPS + 1] = id end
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

	-- All the fights together hold other numbers than any one fight: what must never be drawn under "Current".
	DATA[T.DamageDone] = { [S.Overall] = { { "Tester", "DRUID", 500000, 99, true }, { "Rani", "WARRIOR", 400000, 80 } } }
	DATA[T.HealingDone] = { [S.Overall] = { { "Priest", "PRIEST", 90000, 40 } } }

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
	local function rows() local out = {} for _, c in ipairs({ f:GetChildren() }) do if c.bar and c:IsVisible() then out[#out + 1] = c end end table.sort(out, function(x, y) return x:GetTop() > y:GetTop() end) return out end
	check("no fight fought yet: it says so", f.note:IsVisible() and f.note:GetText() == "No fight yet." and #rows() == 0, f.note:GetText())
	ADVANCE(3, 0.5)
	eq("and the game's current fight is not asked for while none is fought", CALLS.current, 0)
	-- The top line: what is counted and which fights are the game's dropdown buttons, bare; on the plain client, words
	-- that a click moves to the next choice. Then Reset.
	local function shown(which) return which.label:GetText() end
	local function resetText() return f.reset.label:GetText() end
	-- A choice in the top line: picked in the dropdown button's menu, or the word clicked round to it.
	local function choose(which, text)
		if PLAIN then
			for _ = 1, 12 do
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
	eq("no fight shown: no length of one", f.clock:GetText(), "")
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
	local pieces = { f.what, f.when, f.report, f.reset }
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

	-- A fight is fought: the game says so, and its lines are drawn at once, the numbers unread.
	local A = { { "Rani", "WARRIOR", 146000, 205.1 }, { "Tester", "DRUID", 99315, 138.9, true }, { "Pet", "", 1500, 2, nil, 417 } }
	BY_ID[T.DamageDone] = { [1] = A }
	FIGHT(1, "Hogger")
	HIT()
	ELAPSED = 12
	ADVANCE(0.3, 0.1)
	local r = rows()
	eq("a fight being fought: its lines are drawn when the game says they changed", #r, 3)
	check("the amounts are the game's secrets, passed through", issecretvalue(r[1].value:GetText()) and REVEAL(r[1].value:GetText()) == "146 K (205.1)", REVEAL(r[1].value:GetText()))
	eq("which fights still says Current", shown(f.when), "Current")
	eq("with how long it has lasted so far", f.clock:GetText(), "0:12")
	check("the clock stands after which fights, clear of Report and Reset", f.clock:GetLeft() >= f.when:GetRight() and f.clock:GetRight() < f.report:GetLeft() and f.report:GetRight() <= f.reset:GetLeft(), f.clock:GetLeft())
	ELAPSED = 42
	HIT()
	ADVANCE(0.3, 0.1)
	eq("and the clock runs", f.clock:GetText(), "0:42")

	-- The fight ends. Between two fights the game answers "current" with all the fights together: the meter shows the
	-- fight last fought, asked for by its number, however long it waits.
	FIGHT_OVER(42)
	local asked = CALLS.current
	ADVANCE(3, 0.5)
	r = rows()
	eq("after the fight: the same three lines", #r, 3)
	eq("in the game's order, numbered", r[1].rank:GetText() .. " " .. r[1].name:GetText(), "1. Rani")
	eq("the fight's own numbers, not all the fights'", r[1].value:GetText(), "146 K (205.1)")
	check("read by the fight's number", ID_ASKED and ID_ASKED[1] == 1 and ID_ASKED[2] == T.DamageDone, ID_ASKED and ID_ASKED[1])
	ADVANCE(60, 1)
	r = rows()
	check("a minute later: still that fight", #r == 3 and r[1].name:GetText() == "Rani" and r[1].value:GetText() == "146 K (205.1)" and r[2].value:GetText() == "99315 (138.9)", r[1] and r[1].value:GetText())
	eq("still under Current", shown(f.when), "Current")
	eq("with how long the fight lasted", f.clock:GetText(), "0:42")
	-- The record kept with the character's settings says what the game answered (for a wrong list explained later):
	-- here, that "current" was all the fights together once the fight was over.
	local log = table.concat(ns.char.meter.log or {}, "\n")
	check("the record has the fight's number", log:find(" fight 1", 1, true) ~= nil, log)
	check("and what the game answered after it", log:find(" end ", 1, true) ~= nil and log:find(" after ", 1, true) ~= nil, log)
	check("no name is in the record", not log:find("Rani", 1, true) and not log:find("Tester", 1, true))
	check("the record stays short", #ns.char.meter.log <= 60)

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
		check("line " .. i .. ": no ability's icon on a fighter's line", not row.icon:IsVisible())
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
	-- A line takes the mouse (it takes a click): a little lighter under it, and the wheel still moves the list.
	OVER(r[1])
	check("a line under the mouse is a little lighter", r[1].light:IsVisible() and not r[2].light:IsVisible())
	OVER(nil)
	check("and as it was after", not r[1].light:IsVisible())
	check("a line takes no wheel of its own: the list keeps it", not r[1]:IsMouseWheelEnabled() and f:IsMouseWheelEnabled())
	DUMPS["meter"] = DUMP(UIParent)

	-- A second fight: every number is a secret value. Drawing them must not read them.
	BY_ID[T.DamageDone][2] = { { "Rani", "WARRIOR", 2146000, 1205.1 }, { "Tester", "DRUID", 1099315, 938.9, true } }
	FIGHT(2, "Kathris the Haunted")
	ADVANCE(0.3, 0.1)
	HIT()
	ADVANCE(0.3, 0.1)
	r = rows()
	eq("in a fight: two lines", #r, 2)
	check("the text shown is the game's secret, passed through", issecretvalue(r[1].value:GetText()) and REVEAL(r[1].value:GetText()) == "2.1 M (1205.1)", REVEAL(r[1].value:GetText()))
	check("the bar holds the secret amounts", issecretvalue(r[2].bar:GetValue()) and REVEAL(r[2].bar:GetValue()) == 1099315 and REVEAL(select(2, r[2].bar:GetMinMaxValues())) == 2146000)
	check("your own line still stands out", gold(r[2].rank) and not gold(r[1].rank))
	check("no error was raised", #PRINTS == 0, PRINTS[1])
	-- Where the game hides who is who as well (names and the fighters' own numbers), the names pass through unread too.
	PVP = true
	HIT()
	ADVANCE(0.3, 0.1)
	r = rows()
	check("a hidden name is passed through", issecretvalue(r[1].name:GetText()) and REVEAL(r[1].name:GetText()) == "Rani")
	PVP = false
	DUMPS["meter-fight"] = DUMP(UIParent)
	-- A kind with no amount a second: the total alone.
	BY_ID[T.Interrupts] = { [2] = { { "Rani", "WARRIOR", 3 }, { "Tester", "DRUID", 1, nil, true } } }
	check("the top line is clear of the chat's tabs", f.what:GetTop() < t1:GetBottom() and f.reset:GetTop() < tab:GetBottom(), f.what:GetTop() .. " under " .. t1:GetBottom())
	if PLAIN then
		for _ = 1, 7 do CLICK(f.what) end
		eq("seven clicks on: interrupts", shown(f.what), "Interrupts")
	else
		-- What is counted, from the dropdown button: a press opens its menu, the choices as radios in the order of the
		-- game's own meter (damage, then healing, then the rest, a rule between), the one in use ticked; a pick closes
		-- the menu, the button writes it and the meter asks the game for it.
		check("no menu is open", MENU == nil and not f.what:IsMenuOpen())
		CLICK(f.what)
		check("a press on the button opens its menu", MENU ~= nil and MENU_OWNER == f.what and f.what:IsMenuOpen())
		local names = {}
		for _, e in ipairs(MENU.items) do names[#names + 1] = (e.kind == "radio" and tostring(e.text) or e.kind) end
		eq("what the game's own meter counts, in its order", table.concat(names, ", "), "Damage Done, DPS, Damage Taken, Avoidable Damage Taken, Enemy Damage Taken, divider, Healing Done, HPS, divider, Interrupts, Dispels, Deaths")
		check("the one in use is the one ticked", MENU_FIND("Damage Done").isSelected("damage") and not MENU_FIND("Interrupts").isSelected("interrupts"))
		CLICK(f.what)
		check("a second press closes it, nothing chosen", MENU == nil and not f.what:IsMenuOpen() and shown(f.what) == "Damage Done")
		CLICK(f.what)
		CLICK(f.when)
		check("a press on the other button closes the first's menu and opens its own", MENU_OWNER == f.when and not f.what:IsMenuOpen() and f.when:IsMenuOpen())
		local fightNames = {}
		for _, e in ipairs(MENU.items) do fightNames[#fightNames + 1] = e.kind == "radio" and e.text or e.kind end
		eq("this fight, all of them, then the fights the game lists, newest first (the one being fought has no length yet)", table.concat(fightNames, " | "), "Current | Overall | divider | Kathris the Haunted | Hogger  0:42")
		CLICK(f.when)
		CLICK(f.what)
		MENU_PICK("Interrupts")
		check("a pick closes the menu", MENU == nil and not f.what:IsMenuOpen())
		eq("the button writes what was picked", shown(f.what), "Interrupts")
	end
	r = rows()
	eq("a count, with no amount a second", REVEAL(r[1].value:GetText()), "3")
	if PLAIN then
		for _ = 1, 5 do CLICK(f.what, "RightButton") end
		eq("right-clicks go back", shown(f.what), "Damage Taken")
	else
		choose(f.what, "Damage Taken")
		eq("another pick", shown(f.what), "Damage Taken")
	end
	check("nothing counted of that: it says so", f.note:IsVisible() and #rows() == 0)
	local nfile, nsize, nflags = f.note:GetFont()
	check("the note is written like the lines", nfile == CHAT_FONT[1] and nsize == 14 and nflags == "OUTLINE", nfile .. " " .. nsize .. " " .. nflags)
	-- The amount a second first, where that is what is counted.
	BY_ID[T.Dps] = { [2] = { { "Rani", "WARRIOR", 2146000, 1205.1 }, { "Tester", "DRUID", 1099315, 938.9, true } } }
	choose(f.what, "DPS")
	r = rows()
	eq("DPS: the amount a second first, the total beside it", REVEAL(r[1].value:GetText()), "1205.1 (2.1 M)")
	choose(f.what, "Damage Done")
	eq("back to the first", shown(f.what), "Damage Done")
	FIGHT_OVER(251)
	ADVANCE(3, 0.5)
	r = rows()
	check("the second fight over: its lines in plain numbers, by its number", #r == 2 and r[1].value:GetText() == "2.1 M (1205.1)" and ID_ASKED[1] == 2, r[1] and r[1].value:GetText())

	-- More fighters than lines: yours stays in sight, the wheel moves the rest.
	local many = {}
	for i = 1, 14 do many[i] = { "Fighter" .. i, "MAGE", 20000 - i * 1000, 50 - i } end
	many[12] = { "Tester", "DRUID", 8000, 38, true }
	-- The lines of the fight last fought, changed: drawn at the next drawing.
	local function set(list) BY_ID[T.DamageDone][2] = list ADVANCE(1.2, 0.2) end
	set(many)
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
		eq(tag .. ": the fight's length written at", select(2, f.clock:GetFont()), size)
		check(tag .. ": the fight's length between which fights and Report", f.clock:GetText() == "4:11" and f.clock:GetLeft() >= f.when:GetRight() and f.clock:GetRight() < f.report:GetLeft() and f.report:GetRight() <= f.reset:GetLeft(), f.clock:GetText())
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
		set({ { "One", class, 1000, 10 } })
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
	set(many)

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
	for i, piece in ipairs({ f.what, f.when, f.report, f.reset }) do
		local wx, wy = piece:GetCenter()
		eq("top line piece " .. i .. " is the top-most thing where it stands", TOPMOST(wx, wy), piece)
	end
	LAST_ACTIVE = c1
	UPDATE_ANY()

	-- A fighter's abilities ------------------------------------------------------------------------------------------
	-- A click on a line lists that fighter's abilities for what is counted, in the fight shown: the game's own
	-- breakdown, asked for with what the line carried.
	set(A)
	SPELLS[T.DamageDone] = {
		["2:Rani"] = { { 1680, 90000, 126.4 }, { 78, 46000, 64.6 }, { 6603, 10000, 14.1 } },
		["1:Rani"] = { { 78, 500, 12 } },
		["overall:Rani"] = { { 1680, 300000, 60 }, { 78, 100000, 20 } },
		["2:Tester"] = { { 5176, 60000, 80 }, { 16827, 30000, 40, "Cat" }, { 8921, 9315, 18.9 } },
		["2:creature 417"] = { { 16827, 1500, 2 } },
	}
	SPELLS[T.DamageTaken] = { ["2:Rani"] = { { 133, 4000, 5, nil, "Kathris the Haunted" } } }
	BY_ID[T.DamageTaken] = { [2] = { { "Rani", "WARRIOR", 4000, 5 } } }
	r = rows()
	check("no line says whose abilities yet", not f.crumb:IsVisible())
	local sources = CALLS.source
	CLICK(r[1])
	check("a click on a line asks the game for that fighter's abilities", CALLS.source > sources and SOURCE_ASKED[1] == "2" and SOURCE_ASKED[2] == T.DamageDone and SOURCE_ASKED[3] == "Rani", SOURCE_ASKED and (SOURCE_ASKED[1] .. "/" .. SOURCE_ASKED[3]))
	local crumb = f.crumb
	check("a line on top says whose they are", crumb:IsVisible() and crumb.label:GetText() == "Rani", crumb.label:GetText())
	eq("in the class's own colour", colour(crumb.label), "0.78 0.61 0.43")
	eq("with the fighter's total at its right end", crumb.value:GetText(), "146 K")
	check("a chevron before the name", crumb.mark:IsVisible() and crumb.mark:GetRight() <= crumb.label:GetLeft())
	local kl, kb, kw, kh = RECT(crumb)
	check("under the top line, where the first line was", kb + kh <= f.what:GetBottom() and kl >= l and kl + kw <= l + w, kb + kh)
	r = rows()
	eq("the fighter's three abilities", #r, 3)
	check("under the line that says whose", r[1]:GetTop() <= kb, r[1]:GetTop() .. " under " .. kb)
	eq("each by the game's name for it", r[1].name:GetText():gsub("%s*|c%x+|r$", "") .. ", " .. r[2].name:GetText():gsub("%s*|c%x+|r$", "") .. ", " .. r[3].name:GetText():gsub("%s*|c%x+|r$", ""), "Whirlwind, Heroic Strike, Auto Attack")
	eq("its total, its amount a second and its share of the fighter's", r[1].value:GetText(), "90000 (126.4)  62%")
	eq("the smallest too", r[3].value:GetText(), "10000 (14.1)  7%")
	for i, row in ipairs(r) do
		check("ability " .. i .. ": its icon, no number", row.icon:IsVisible() and not row.rank:IsVisible() and row.icon:GetTexture() == 130000 + ({ 1680, 78, 6603 })[i], row.icon:GetTexture())
		check("ability " .. i .. ": the icon before the name, inside the line", row.icon:GetLeft() >= row:GetLeft() and row.icon:GetRight() <= row.name:GetLeft() and row.icon:GetTop() <= row:GetTop() and row.icon:GetBottom() >= row:GetBottom())
		local rl, rb, rw, rh = RECT(row)
		check("ability " .. i .. ": inside the meter", rl >= l and rl + rw <= l + w and rb >= b and rb + rh <= b + h)
		check("ability " .. i .. ": name and amount inside the line", row.name:GetLeft() >= rl and row.value:GetRight() <= rl + rw and not row.name:IsTruncated())
	end
	lo, hi = r[2].bar:GetMinMaxValues()
	check("the bar: the ability's amount against the fighter's largest", lo == 0 and hi == 90000 and r[2].bar:GetValue() == 46000)
	cr, cg, cb = r[1].bar:GetStatusBarColor()
	check("the bars keep the fighter's class colour", math.abs(cr - 0.4836) < 0.001 and math.abs(cg - 0.3782) < 0.001 and math.abs(cb - 0.2666) < 0.001)
	OVER(r[1])
	check("an ability under the mouse: the game's own tooltip of it", TIP[1] == "SetSpellByID" and TIP[2] == 1680, TIP[1])
	OVER(nil)
	DUMPS["meter-abilities"] = DUMP(UIParent)
	-- What is counted and which fights can be changed while the abilities are up: the same fighter, asked for again.
	choose(f.what, "Damage Taken")
	check("another kind of thing: the same fighter's", crumb:IsVisible() and crumb.label:GetText() == "Rani" and SOURCE_ASKED[2] == T.DamageTaken and SOURCE_ASKED[3] == "Rani")
	r = rows()
	check("what hit, and who did it", #r == 1 and r[1].name:GetText():find("Fireball", 1, true) == 1 and r[1].name:GetText():find("Kathris the Haunted", 1, true) ~= nil, r[1] and r[1].name:GetText())
	choose(f.what, "Healing Done")
	check("nothing of a kind from that fighter: it says so, the line on top stays", crumb:IsVisible() and #rows() == 0 and f.note:IsVisible() and f.note:GetText() == "Nothing of that from this fighter in this fight.", f.note:GetText())
	choose(f.what, "Damage Done")
	if PLAIN then CLICK(f.when) else choose(f.when, "Overall") end
	eq("all the fights", shown(f.when), "Overall")
	r = rows()
	check("the fighter's abilities over all the fights", crumb:IsVisible() and SOURCE_ASKED[1] == "overall" and #r == 2 and r[1].value:GetText() == "300 K (60)  75%", r[1] and r[1].value:GetText())
	if PLAIN then CLICK(f.when, "RightButton") else choose(f.when, "Current") end
	r = rows()
	check("and of the fight again", SOURCE_ASKED[1] == "2" and #r == 3)
	-- Back to the fighters: the line on top, or a right-click on an ability.
	CLICK(crumb)
	r = rows()
	check("a click on the line on top takes back to the fighters", not crumb:IsVisible() and #r == 3 and r[1].name:GetText() == "Rani" and r[1].rank:IsVisible() and not r[1].icon:IsVisible() and r[1].rank:GetText() == "1.")
	check("the first line back where it was", r[1]:GetTop() < f.what:GetBottom() and r[1]:GetTop() > f.what:GetBottom() - 12, r[1]:GetTop())
	CLICK(r[2], "RightButton")
	check("the other button lists a fighter's abilities too, as in the game's own window", crumb:IsVisible() and crumb.label:GetText() == "Tester" and SOURCE_ASKED[3] == "Tester")
	r = rows()
	check("a pet's ability names the pet", r[2].name:GetText():find("Claw", 1, true) == 1 and r[2].name:GetText():find("Cat", 1, true) ~= nil, r[2].name:GetText())
	eq("your own line's colour on the line on top", colour(crumb.label), "1.00 0.49 0.04")
	CLICK(r[1])
	check("a click on an ability changes nothing", crumb:IsVisible() and #rows() == 3)
	CLICK(r[1], "RightButton")
	check("a right-click on an ability takes back to the fighters", not crumb:IsVisible() and rows()[1].name:GetText() == "Rani")
	-- What has no class (a pet, a creature) is named to the game by its creature number.
	CLICK(rows()[3])
	check("a creature's line: its abilities by its creature number", crumb:IsVisible() and SOURCE_ASKED[3] == "creature 417" and #rows() == 1, SOURCE_ASKED[3])
	eq("its name in white", colour(crumb.label), "1.00 1.00 1.00")
	CLICK(crumb)
	-- More abilities than lines: the wheel moves them, the line on top stays.
	local long = {}
	for i = 1, 12 do long[i] = { 6603, 1300 - i * 100, 13 - i } end
	SPELLS[T.DamageDone]["2:Rani"] = long
	CLICK(rows()[1])
	r = rows()
	check("more abilities than lines: one line fewer than fighters fit", #r == room - 1, #r)
	eq("the largest first", r[1].value:GetText(), "1200 (12)  15%")
	WHEEL(f, -1)
	check("the wheel moves the abilities, the line on top stays", crumb:IsVisible() and rows()[1].value:GetText() == "1100 (11)  14%", rows()[1].value:GetText())
	for _ = 1, 20 do WHEEL(f, -1) end
	eq("down to the last", rows()[#rows()].value:GetText(), "100 (1)  1%")
	CLICK(crumb)
	check("back: the fighters from the top", rows()[1].name:GetText() == "Rani")

	-- In a fight the abilities' numbers, names and icons are secret values: drawn unread, with no share (it cannot be
	-- worked out), and the fighter named to the game by what the line carried.
	BY_ID[T.DamageDone][3] = { { "Rani", "WARRIOR", 50000, 400 }, { "Tester", "DRUID", 40000, 320, true } }
	SPELLS[T.DamageDone]["3:Rani"] = { { 1680, 30000, 240 }, { 78, 20000, 160 } }
	FIGHT(3, "Old Gloomlurker")
	HIT()
	ADVANCE(0.3, 0.1)
	PVP = true
	HIT()
	ADVANCE(0.3, 0.1)
	r = rows()
	check("a third fight, who is who hidden", #r == 2 and issecretvalue(r[1].name:GetText()))
	CLICK(r[1])
	r = rows()
	check("the abilities of a fighter the add-on cannot name", crumb:IsVisible() and issecretvalue(crumb.label:GetText()) and REVEAL(crumb.label:GetText()) == "Rani" and SOURCE_ASKED[3] == "Rani" and #r == 2, SOURCE_ASKED[3])
	check("an ability's name is the game's secret, passed through", issecretvalue(r[1].name:GetText()) and REVEAL(r[1].name:GetText()):find("Whirlwind", 1, true) == 1, REVEAL(r[1].name:GetText()))
	check("its amount and amount a second too, with no share", issecretvalue(r[1].value:GetText()) and REVEAL(r[1].value:GetText()) == "30000 (240)", REVEAL(r[1].value:GetText()))
	check("its icon too", issecretvalue(r[1].icon:GetTexture()) and REVEAL(r[1].icon:GetTexture()) == 131680)
	check("the fighter's total on the line on top", issecretvalue(crumb.value:GetText()) and REVEAL(crumb.value:GetText()) == "50000")
	TIP = {}
	OVER(r[1])
	check("no tooltip for an ability the add-on cannot name, and no error", TIP[1] ~= "SetSpellByID" and #PRINTS == 0, PRINTS[1])
	OVER(nil)
	SPELLS[T.DamageDone]["3:Rani"] = { { 1680, 60000, 250 }, { 78, 25000, 160 }, { 6603, 5000, 20 } }
	HIT()
	ADVANCE(0.3, 0.1)
	check("the abilities follow the fight", #rows() == 3 and REVEAL(rows()[1].value:GetText()) == "60000 (250)")
	PVP = false
	FIGHT_OVER(30)
	ADVANCE(3, 0.5)
	r = rows()
	check("the fight over: the same fighter's abilities, by the fight's number, with their share", crumb:IsVisible() and SOURCE_ASKED[1] == "3" and #r == 3 and r[1].value:GetText() == "60000 (250)  67%", r[1] and r[1].value:GetText())
	check("no error was raised along the way", #PRINTS == 0, PRINTS[1])
	CLICK(crumb)

	-- Deaths: who died and how far into the fight; a click opens the game's own recap of that death.
	BY_ID[T.Deaths] = { [3] = { { "Rani", "WARRIOR", 0, nil, nil, nil, 71, 95 }, { "Tester", "DRUID", 0, nil, true, nil, 72, 12 } } }
	choose(f.what, "Deaths")
	r = rows()
	check("deaths: a line each, by name, with the time into the fight", #r == 2 and r[1].name:GetText() == "Rani" and r[1].value:GetText() == "1:35" and r[2].value:GetText() == "0:12" and r[1].rank:GetText() == "", r[1] and r[1].value:GetText())
	CLICK(r[1])
	check("a click on a death opens the game's recap of it, not a list of abilities", RECAPS[#RECAPS] == 71 and not crumb:IsVisible(), RECAPS[#RECAPS])
	choose(f.what, "Damage Done")

	-- The game that does not list the fight being fought, and lists a fight only a while after it ends: during the
	-- fight the lines are the game's current fight's; when it ends, what was drawn stays until the game has filed the
	-- fight; then the fight is read by its number. All the fights together never show under "Current".
	FILE_LIVE = false
	BY_ID[T.DamageDone][4] = { { "Tester", "DRUID", 7000, 70, true }, { "Rani", "WARRIOR", 6000, 60 } }
	FIGHT(4, "Defias Pillager")
	HIT()
	ADVANCE(0.3, 0.1)
	r = rows()
	check("a fight the game does not list yet: drawn from its current fight", #r == 2 and REVEAL(r[1].value:GetText()) == "7000 (70)" and TYPE_ASKED[1] == S.Current)
	FIGHT_OVER(20, false)
	ADVANCE(6, 0.5)
	r = rows()
	check("over and not filed yet: what was drawn stays", #r == 2 and REVEAL(r[1].value:GetText()) == "7000 (70)" and REVEAL(r[1].name:GetText()) == "Tester", r[1] and REVEAL(r[1].value:GetText()))
	FILE()
	ADVANCE(1.5, 0.5)
	r = rows()
	check("filed: read by its number, in plain numbers", #r == 2 and r[1].value:GetText() == "7000 (70)" and ID_ASKED[1] == 4, r[1] and r[1].value:GetText())
	-- The same, with a game that never files it: after a while the newest fight the game lists is shown rather than
	-- nothing, and never all the fights together.
	BY_ID[T.DamageDone][5] = { { "Tester", "DRUID", 300, 3, true } }
	FIGHT(5, "Rat")
	HIT()
	ADVANCE(0.3, 0.1)
	FIGHT_OVER(5, false)
	PENDING = nil
	ADVANCE(15, 0.5)
	r = rows()
	check("a fight the game never lists: the newest it does list", #r == 2 and r[1].value:GetText() == "7000 (70)" and ID_ASKED[1] == 4, r[1] and r[1].value:GetText())
	for _, row in ipairs(r) do check("never all the fights together under Current", row.value:GetText() ~= "500 K (99)" and row.value:GetText() ~= "400 K (80)") end
	FILE_LIVE = true

	-- All the fights; a reset takes two clicks.
	choose(f.when, "Overall")
	eq("which fights: all of them", shown(f.when), "Overall")
	eq("asked of the game", TYPE_ASKED[1], S.Overall)
	eq("and drawn", rows()[1].value:GetText(), "500 K (99)")
	eq("all the fights: no length of one", f.clock:GetText(), "")
	choose(f.when, "Current")
	eq("and back to this fight", shown(f.when), "Current")
	eq("the last fight again", rows()[1].value:GetText(), "7000 (70)")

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

		-- A long evening. The game keeps up to thirty fights (read in its answers on December 17, 2026); the menu stays
		-- short whatever it keeps: the ten newest in the list, the older ones under "Earlier fights", twenty to a
		-- piece, and nothing of the game's scrolling menus, which draw an add-on's lines one on top of the other
		-- (seen in the game on December 18, 2026).
		local three = SESSIONS
		local function evening(n)
			SESSIONS = {}
			for i = 1, n do SESSIONS[i] = { i, "Boar " .. i, i } end
			CLICK(f.when)
			local kinds, fights, longest = {}, {}, 0
			local function walk(d, depth)
				for _, e in ipairs(d.items) do
					if depth == 0 then kinds[#kinds + 1] = e.kind == "button" and ("[" .. e.text .. "]") or e.kind == "title" and ("(" .. e.text .. ")") or e.kind end
					if e.kind == "radio" and type(e.data) == "number" then fights[#fights + 1] = e.data end
					if e.kind == "button" then
						longest = math.max(longest, #e.items)
						walk(e, depth + 1)
					end
				end
			end
			walk(MENU, 0)
			local inOrder = true
			for i = 1, #fights do if fights[i] ~= n + 1 - i then inOrder = false end end
			return kinds, fights, longest, inOrder
		end
		-- thirty fights, what the game keeps: the ten newest and one piece with the other twenty
		local kinds, fights, longest, inOrder = evening(30)
		eq("30 fights: the two, a line, the ten newest and one piece", table.concat(kinds, " "), "radio radio divider" .. string.rep(" radio", 10) .. " [Earlier fights]")
		eq("the newest is the first under the line", MENU.items[4].text, "Boar 30  0:30")
		eq("the tenth newest is the last in the list", MENU.items[13].text, "Boar 21  0:21")
		eq("the piece holds the other twenty", #MENU_FIND("Earlier fights").items, 20)
		check("every fight is in the menu once, newest first", #fights == 30 and inOrder, #fights)
		-- a fight in the piece can be picked, and is the one shown and ticked
		local piece = MENU_PICK("Earlier fights")
		check("the piece opens and picks nothing", MENU ~= nil and piece ~= nil and #piece.items == 20)
		MENU_PICK("Boar 7  0:07", piece)
		check("a pick in the piece closes the menu", MENU == nil)
		eq("and that fight is shown", shown(f.when), "Boar 7")
		check("asked of the game by its number", ID_ASKED[1] == 7, ID_ASKED[1])
		CLICK(f.when)
		check("and ticked in the piece, nothing else", MENU_FIND("Boar 7  0:07", MENU_FIND("Earlier fights")).isSelected(7) and not MENU_FIND("Current").isSelected(false) and not MENU_FIND("Boar 30  0:30").isSelected(30))
		CLOSE_MENUS()
		-- up to twelve fights: all in the list, no piece for one or two
		for _, n in ipairs({ 1, 10, 11, 12 }) do
			kinds, fights, longest, inOrder = evening(n)
			check(n .. " fights: all in the list, no piece", #MENU.items == 3 + n and longest == 0 and #fights == n and inOrder, #MENU.items)
			CLOSE_MENUS()
		end
		kinds, fights = evening(13)
		eq("13 fights: ten in the list and a piece", #MENU.items, 3 + 10 + 1)
		eq("with the three oldest", #MENU_FIND("Earlier fights").items, 3)
		eq("the oldest last", MENU_FIND("Earlier fights").items[3].text, "Boar 1  0:01")
		CLOSE_MENUS()
		-- more than the game keeps today: pieces of twenty, each saying which fights it holds
		kinds, fights, longest, inOrder = evening(57)
		eq("57 fights: three pieces", table.concat(kinds, " ", 14), "[Earlier fights, 11 to 30] [Earlier fights, 31 to 50] [Earlier fights, 51 to 57]")
		check("every fight once, newest first, through the pieces", #fights == 57 and inOrder, #fights)
		eq("no piece is longer than twenty", longest, 20)
		piece = MENU_PICK("Earlier fights, 31 to 50")
		MENU_PICK("Boar 20  0:20", piece)
		eq("a fight of a later piece is shown", shown(f.when), "Boar 20")
		-- far more: the menu still fits, and says what it leaves out
		kinds, fights, longest, inOrder = evening(300)
		eq("300 fights: the list has no more than 24 lines", #MENU.items, 2 + 1 + 10 + 10 + 1)
		check("210 of them can be picked, newest first", #fights == 210 and inOrder, #fights)
		eq("and the rest are counted", kinds[#kinds], "(90 older fights are not listed)")
		CLOSE_MENUS()
		check("the game's scrolling menu is never asked for", MENU_SCROLLED ~= true)
		-- back to the three fights, the first one picked
		SESSIONS = three
		CLICK(f.when)
		MENU_PICK("Defias Pillager  0:42")
	end
	eq("which fights: the kept fight's name", shown(f.when), "Defias Pillager")
	check("asked of the game by its number", ID_ASKED[1] == 1 and ID_ASKED[2] == T.DamageDone, ID_ASKED[1] .. "/" .. ID_ASKED[2])
	eq("its lines are drawn", #rows(), 2)
	check("your own first, as the game gave them", rows()[1].name:GetText() == "Tester" and rows()[2].name:GetText() == "Mage", rows()[1].name:GetText())
	eq("with how long it lasted", f.clock:GetText(), "0:42")
	choose(f.what, "Healing Done")
	check("what is counted changes within that fight", ID_ASKED[1] == 1 and ID_ASKED[2] == T.HealingDone and rows()[1].name:GetText() == "Priest")
	choose(f.what, "Damage Done")
	if PLAIN then CLICK(f.when, "RightButton") else choose(f.when, second .. "  1:15") end
	eq("a fight the game gave no name is called by its number", shown(f.when), second)
	check("a fight with nothing of what is counted says so", f.note:IsVisible() and f.note:GetText() == "Nothing of that in this fight." and #rows() == 0, f.note:GetText())
	if PLAIN then CLICK(f.when, "RightButton") else choose(f.when, LONG .. "  4:11") end
	check("a long name is cut", shown(f.when):sub(-3) == "..." and shown(f.when):sub(1, 12) == LONG:sub(1, 12), shown(f.when))
	check("to the room between what is counted and the fight's length", f.when:GetLeft() > f.what:GetRight() and f.when:GetRight() <= f.clock:GetLeft() and f.clock:GetRight() < f.report:GetLeft(), f.when:GetRight() .. " against " .. f.clock:GetLeft())
	eq("and its lines are drawn", #rows(), 1)
	-- The game forgets the fight shown (it keeps only so many): the meter goes back to this fight, which is the newest
	-- the game still lists.
	SESSIONS = { SESSIONS[1], SESSIONS[2] }
	asked = CALLS.current
	ADVANCE(1.5, 0.5)
	eq("a fight the game no longer has gives way to this fight", shown(f.when), "Current")
	check("which is the newest fight the game lists, by its number", ID_ASKED[1] == 2 and CALLS.current == asked, ID_ASKED[1])
	-- A reset from elsewhere (the game's own meter window) forgets the fight shown too.
	if PLAIN then CLICK(f.when, "RightButton") else choose(f.when, "Defias Pillager  0:42") end
	eq("a kept fight shown", shown(f.when), "Defias Pillager")
	CLICK(rows()[1])
	check("and one of its fighters' abilities", crumb:IsVisible())
	SESSIONS, BY_ID = {}, {}
	FIRE("DAMAGE_METER_RESET")
	eq("a reset elsewhere brings this fight back", shown(f.when), "Current")
	check("and the fighters, of which there are none", not crumb:IsVisible() and #rows() == 0 and f.note:GetText() == "No fight yet.", f.note:GetText())
	-- A client whose meter keeps no list of fights: the two choices, and the game's current fight is what it has.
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
	asked = CALLS.current
	ADVANCE(1.5, 0.5)
	check("and its current fight is asked for, there being nothing else to ask", CALLS.current > asked)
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
	ADVANCE(1.5, 0.5)
	eq("where the game keeps no meter, its reason is shown", f.note:GetText(), "Not kept in this place.")
	AVAILABLE = true
	-- A reading the game refuses: said once in the meter, no error raised.
	choose(f.when, "Overall")
	local real = C_DamageMeter.GetCombatSessionFromType
	C_DamageMeter.GetCombatSessionFromType = function() return setmetatable({}, { __index = function() error("the game refuses this table to add-ons") end }) end
	ADVANCE(1.5, 0.5)
	check("a reading the game refuses is said in the meter", f.note:IsVisible() and f.note:GetText():find("not giving"), f.note:GetText())
	C_DamageMeter.GetCombatSessionFromType = real
	choose(f.when, "Current")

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
	-- A fight fought while the chat is up: the meter, opened after it, shows that fight.
	BY_ID[T.DamageDone] = { [9] = { { "Tester", "DRUID", 4200, 42, true } } }
	FIGHT(9, "Hogger")
	HIT()
	FIGHT_OVER(100)
	ADVANCE(20, 1)
	CLICK(tab)
	check("a fight fought with the meter away is the one shown when it opens", #rows() == 1 and rows()[1].value:GetText() == "4200 (42)" and f.clock:GetText() == "1:40", rows()[1] and rows()[1].value:GetText())
	CLICK(t1)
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
		eq("what is counted, then which fights", table.concat(names, ", "), "Damage Done, DPS, Damage Taken, Avoidable Damage Taken, Enemy Damage Taken, Healing Done, HPS, Interrupts, Dispels, Deaths, Current, Overall, Hogger  1:40")
		check("the one in use is the one ticked", MENU_FIND("Damage Done").isSelected("damage") and not MENU_FIND("Healing Done").isSelected("healing") and MENU_FIND("Current").isSelected(false) and not MENU_FIND("Overall").isSelected(true))
		MENU_PICK("Healing Done")
		check("a choice closes the menu and shows the meter", MENU == nil and M.Shown())
		eq("the dropdown button writes what was chosen there", shown(f.what), "Healing Done")
		eq("asked of the game", ID_ASKED[2], T.HealingDone)
		CLICK(tab, "RightButton")
		MENU_PICK("Overall")
		eq("all the fights, from the menu: written by the other button", shown(f.when), "Overall")
		eq("asked of the game too", TYPE_ASKED[1], S.Overall)
		CLICK(f.what)
		check("the button's own menu ticks what the tab's menu chose", MENU_FIND("Healing Done").isSelected("healing") and not MENU_FIND("Damage Done").isSelected("damage"))
		CLICK(f.what)
		CLICK(tab, "RightButton")
		MENU_PICK("Current")
		CLICK(tab, "RightButton")
		MENU_PICK("Damage Done")
		eq("and back", shown(f.what) .. "/" .. shown(f.when), "Damage Done/Current")
		-- The tab's menu stays short: one or two kept fights in it, more of them under "Earlier fights", twenty to
		-- a piece, and never the game's scrolling menu.
		local one = SESSIONS
		local function tabMenu(n)
			SESSIONS = {}
			for i = 1, n do SESSIONS[i] = { i, "Boar " .. i, i } end
			CLICK(tab, "RightButton")
			local tail = {}
			local from
			for i, e in ipairs(MENU.items) do if e.text == "Overall" then from = i + 1 end end
			for i = from, #MENU.items do
				local e = MENU.items[i]
				tail[#tail + 1] = e.kind == "button" and ("[" .. e.text .. ":" .. #e.items .. "]") or e.kind == "radio" and e.text or e.kind
			end
			return table.concat(tail, " | ")
		end
		eq("two kept fights stand in the tab's menu", tabMenu(2), "divider | Boar 2  0:02 | Boar 1  0:01 | divider | [Report:6] | [Reset:1]")
		eq("three go under Earlier fights", tabMenu(3), "divider | [Earlier fights:3] | divider | [Report:6] | [Reset:1]")
		eq("thirty, what the game keeps, in two pieces", tabMenu(30), "divider | [Earlier fights, 1 to 20:20] | [Earlier fights, 21 to 30:10] | divider | [Report:6] | [Reset:1]")
		check("the tab's menu stays short: two lines for the fights, one for Report", #MENU.items <= 23, #MENU.items)
		MENU_PICK("Boar 5  0:05", MENU_PICK("Earlier fights, 21 to 30"))
		check("a fight picked there closes the menu and shows the meter", MENU == nil and M.Shown())
		eq("written by the top line", shown(f.when), "Boar 5")
		check("the game's scrolling menu is never asked for", MENU_SCROLLED ~= true)
		SESSIONS = one
		CLICK(tab, "RightButton")
		MENU_PICK("Current")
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

	-- Whatever the game answers about its "current" fight while none is fought (all the fights together, nothing, the
	-- last fight), and whether or not it lists a fight while it is fought: under "Current" stand the fight being
	-- fought, then the fight last fought, and never anything else.
	CLICK(tab)
	local base = 20
	for _, after in ipairs({ "overall", "empty", "last" }) do
		for _, fileLive in ipairs({ true, false }) do
			local tag = "current answers " .. after .. (fileLive and ", fights listed while fought" or ", fights listed when over")
			C_DamageMeter.ResetAllCombatSessions()
			AFTER, FILE_LIVE = after, fileLive
			DATA[T.DamageDone] = { [S.Overall] = { { "Tester", "DRUID", 999999, 99, true }, { "Rani", "WARRIOR", 888888, 88 } } }
			local one, two = base + 1, base + 2
			base = base + 2
			BY_ID[T.DamageDone] = { [one] = { { "Rani", "WARRIOR", 1000, 10 }, { "Tester", "DRUID", 900, 9, true } }, [two] = { { "Tester", "DRUID", 2200, 22, true } } }
			local function first() local row = rows()[1] return row and REVEAL(row.value:GetText()) or "none" end
			ADVANCE(1.5, 0.5)
			eq(tag .. ": nothing fought yet", first(), "none")
			FIGHT(one, "One")
			HIT()
			ADVANCE(0.3, 0.1)
			eq(tag .. ": the fight being fought", first(), "1000 (10)")
			BY_ID[T.DamageDone][one][1][3] = 1500
			HIT()
			ADVANCE(0.3, 0.1)
			eq(tag .. ": its numbers follow", first(), "1500 (10)")
			ADVANCE(1.2, 0.2) -- a lull: nothing said by the game for more than a second
			eq(tag .. ": a lull in the fight changes nothing", first(), "1500 (10)")
			HIT()
			ADVANCE(0.2, 0.1)
			FIGHT_OVER(30, fileLive and nil or false)
			ADVANCE(4, 0.5)
			eq(tag .. ": the fight just over", first(), "1500 (10)")
			FILE()
			ADVANCE(12, 0.5)
			eq(tag .. ": the fight last fought, a while after", first(), "1500 (10)")
			eq(tag .. ": two lines still", #rows(), 2)
			FIGHT(two, "Two")
			ADVANCE(0.3, 0.1)
			HIT()
			ADVANCE(0.3, 0.1)
			eq(tag .. ": the next fight takes its place", first(), "2200 (22)")
			eq(tag .. ": with its one line", #rows(), 1)
			FIGHT_OVER(12)
			ADVANCE(40, 1)
			eq(tag .. ": and stays when it is over", first(), "2200 (22)")
			eq(tag .. ": under Current", shown(f.when), "Current")
		end
	end
	AFTER, FILE_LIVE = "overall", true
	C_DamageMeter.ResetAllCombatSessions()
	check("no error was raised in any of them", #PRINTS == 0, PRINTS[1])
	CLICK(t1)

	-- Report -----------------------------------------------------------------------------------------------------------
	-- The list shown goes to chat: a line that says what it is, then its first lines as the meter writes them, all in
	-- the click that asked. Report stands in the top line before Reset: the game's menu of where it can go right now
	-- and of how many lines (on the plain client, a click posts to your group's chat, or to say). In a fight nothing
	-- goes out: the game hides its numbers; nor while the game lets no add-on post in chat.
	do
		local D = T.DamageDone
		ns.char.meter.view, ns.char.meter.overall, ns.char.meter.lines = "damage", nil, nil
		BY_ID[D] = { [41] = { { "Rani", "WARRIOR", 146000, 205.1 }, { "Tester", "DRUID", 99315, 138.9, true }, { "Pet", "", 1500, 2, nil, 417 }, { "Mira", "MAGE", 1200, 1.5 }, { "Olek", "ROGUE", 900, 1 }, { "Sana", "PRIEST", 40, 0.1 }, { "Bo", "HUNTER", 7, 0 } } }
		BY_ID[T.Dps] = BY_ID[D]
		BY_ID[T.Interrupts] = { [41] = { { "Rani", "WARRIOR", 3 }, { "Olek", "ROGUE", 1 } } }
		BY_ID[T.Deaths] = { [41] = { { "Olek", "ROGUE", 1, nil, nil, nil, 7, 65 }, { "Bo", "HUNTER", 1 } } }
		DATA[D] = { [S.Overall] = { { "Rani", "WARRIOR", 200000, 150 }, { "Tester", "DRUID", 120000, 90.5, true } } }
		SPELLS[D] = { Tester = { { 5176, 60000, 80.5 }, { 8921, 30000, 40.2 }, { 16827, 9315, 18.2, "Cat" } } }
		SENT, ERRORS, BLOCKED = {}, {}, 0
		-- what went out since last asked, and what was said where the game says what cannot be done
		local function said()
			local out = {}
			for i, m in ipairs(SENT) do out[i] = m[2] .. (m[3] and (" to " .. m[3]) or "") .. ": " .. m[1] end
			SENT = {}
			return table.concat(out, " | ")
		end
		local function told() local e = ERRORS[#ERRORS] ERRORS = {} return e and e[1] or "nothing" end
		local function entries(from)
			local out = {}
			for _, e in ipairs((from or MENU).items) do
				out[#out + 1] = e.kind == "divider" and "-" or e.kind == "title" and ("(" .. e.text .. ")") or e.kind == "radio" and ((e.isSelected(e.data) and "*" or "") .. e.text) or e.text
			end
			return table.concat(out, " | ")
		end
		-- asks for a report: an entry of Report's menu, or on the plain client a click on the word
		local function reportTo(entry)
			CLICK(f.report)
			if PLAIN then return end
			if MENU_OWNER ~= f.report then error("the press did not open Report's menu", 2) end
			MENU_PICK(entry)
		end
		local FIVE = "1. Rani  146 K (205.1) | SAY: 2. Tester  99315 (138.9) | SAY: 3. Pet  1500 (2) | SAY: 4. Mira  1200 (1.5) | SAY: 5. Olek  900 (1)"
		CLICK(tab)
		ADVANCE(0.3, 0.1)
		eq("Report stands in the top line", shown(f.report), "Report")
		eq("quiet, as Reset is", colour(f.report.label), "0.72 0.72 0.72")
		check("between which fights and Reset, clear of both", f.report:GetLeft() > f.when:GetRight() and f.report:GetRight() <= f.reset:GetLeft(), f.report:GetRight())
		eq("on the top line's own line", f.report:GetTop(), f.reset:GetTop())
		check("a word with no chevron, as Reset is", f.report.chevron == nil)
		if PLAIN then
			check("a plain button on a client without the game's menus", f.report.intrinsic == nil)
		else
			check("one of the game's dropdown buttons, bare", f.report.intrinsic == "DropdownButton")
		end
		OVER(f.report)
		eq("white under the mouse", colour(f.report.label), "1.00 1.00 1.00")
		check("and it says what it does", TIP[2] == "Report" and tostring(TIP[6]):find(PLAIN and "your group's chat" or "pick where", 1, true) ~= nil, TIP[6])
		OVER(nil)
		-- Nothing fought yet.
		reportTo("Say")
		eq("no fight yet: nothing goes out", said(), "")
		eq("and it is said", told(), "Nothing to report yet.")
		-- In a fight.
		FIGHT(41, "Hogger") HIT() ELAPSED = 100
		ADVANCE(0.3, 0.1)
		reportTo("Say")
		eq("in a fight nothing goes out: the game hides its numbers", said(), "")
		eq("and it is said why", told(), "Report after the fight: the game hides its numbers during one.")
		eq("the word stays Report", shown(f.report), "Report")
		PVP = true
		HIT() ADVANCE(0.3, 0.1)
		reportTo("Say")
		eq("nor where the game hides the names too", said() .. told(), "Report after the fight: the game hides its numbers during one.")
		PVP = false
		-- Should the game hide its numbers at a time it does not call a fight, none is read all the same.
		local inFight = InCombatLockdown
		InCombatLockdown = function() return false end
		reportTo("Say")
		eq("numbers hidden outside what the game calls a fight: nothing goes out, nothing is read", said() .. told(), "The game is hiding these numbers right now. Report in a moment.")
		CLICK(rows()[2])
		ADVANCE(0.3, 0.1)
		reportTo("Say")
		eq("nor of a fighter's abilities", said() .. told(), "The game is hiding these numbers right now. Report in a moment.")
		CLICK(f.crumb)
		-- each number of a line on its own: a count alone, a name alone, an amount a second alone
		ns.char.meter.view = "interrupts"
		ADVANCE(1.2, 0.2)
		reportTo("Say")
		eq("nor a count that stands alone", said() .. told(), "The game is hiding these numbers right now. Report in a moment.")
		ns.char.meter.view = "deaths"
		PVP = true
		HIT(T.Deaths) ADVANCE(0.3, 0.1)
		reportTo("Say")
		eq("nor a name, where the names are hidden", said() .. told(), "The game is hiding these numbers right now. Report in a moment.")
		PVP = false
		ns.char.meter.view = "damage"
		HIT() ADVANCE(0.3, 0.1)
		InCombatLockdown = inFight
		-- After it.
		FIGHT_OVER(100)
		ADVANCE(3, 0.5)
		CLICK(f.report)
		if not PLAIN then
			eq("Report's menu: where to, then how many lines", entries(), "(Report to) | Say | - | *5 lines | 10 lines | 25 lines")
			MENU_PICK("Say")
			check("a pick closes the menu", MENU == nil)
		end
		eq("the list goes out: what it is, then its first five lines as the meter writes them", said(), "SAY: Damage Done, Hogger (1:40) | SAY: " .. FIVE)
		eq("the fight is named as the game filed it, not by the game's word for the current one", shown(f.when), "Current")
		eq("nothing was blocked: every line went out in the click", BLOCKED, 0)
		eq("nothing more is said of it", told(), "nothing")
		eq("but in the top line: Sent", shown(f.report), "Sent")
		eq("in gold", colour(f.report.label), "1.00 0.82 0.00")
		check("still clear of the fight's length and of Reset", f.clock:GetRight() < f.report:GetLeft() and f.report:GetRight() <= f.reset:GetLeft())
		ADVANCE(3, 0.5)
		eq("for a moment", shown(f.report), "Report")
		eq("then quiet again", colour(f.report.label), "0.72 0.72 0.72")
		eq("and no line follows later", #SENT, 0)
		if not PLAIN then
			-- How many lines.
			CLICK(f.report)
			MENU_PICK("10 lines")
			check("a length picked leaves the menu open", MENU ~= nil and MENU_OWNER == f.report)
			eq("and is the one ticked", entries(), "(Report to) | Say | - | 5 lines | *10 lines | 25 lines")
			eq("nothing went out for it", #SENT, 0)
			MENU_PICK("Say")
			eq("ten lines asked for, seven fighters: the seven", #SENT, 8)
			eq("the last one last", SENT[8][1], "7. Bo  7 (0)")
			eq("kept with the character's settings", ns.char.meter.lines, 10)
			SENT = {}
			CLICK(f.report)
			MENU_PICK("5 lines")
			CLOSE_MENUS()
			eq("five again", ns.char.meter.lines, 5)
		end
		-- Where to: what you are in right now, in the order of the game's own chat menu.
		GROUP = "party"
		CLICK(f.report)
		if not PLAIN then
			eq("in a party: Party", entries(), "(Report to) | Say | Party | - | *5 lines | 10 lines | 25 lines")
			MENU_PICK("Party")
		end
		check("to the party" .. (PLAIN and ", the plain client's own pick" or ""), #SENT == 6 and SENT[1][2] == "PARTY" and SENT[6][2] == "PARTY" and SENT[1][3] == nil, SENT[1] and SENT[1][2])
		SENT = {}
		GROUP = "raid"
		CLICK(f.report)
		if not PLAIN then
			eq("in a raid: Raid, and no Party", entries(), "(Report to) | Say | Raid | - | *5 lines | 10 lines | 25 lines")
			MENU_PICK("Raid")
		end
		check("to the raid", #SENT == 6 and SENT[1][2] == "RAID" and SENT[6][2] == "RAID", SENT[1] and SENT[1][2])
		SENT = {}
		INSTANCE_GROUP, GUILDED = "party", true
		CLICK(f.report)
		if not PLAIN then
			eq("an instance's group and a guild too", entries(), "(Report to) | Say | Raid | Instance | Guild | - | *5 lines | 10 lines | 25 lines")
			MENU_PICK("Guild")
			check("to the guild", #SENT == 6 and SENT[1][2] == "GUILD", SENT[1] and SENT[1][2])
			SENT = {}
			CLICK(f.report)
			MENU_PICK("Instance")
		end
		check("to the instance's group" .. (PLAIN and ": it comes before the raid for the plain client's pick" or ""), #SENT == 6 and SENT[1][2] == "INSTANCE_CHAT", SENT[1] and SENT[1][2])
		SENT = {}
		GROUP, INSTANCE_GROUP, GUILDED = nil, nil, false
		if not PLAIN then
			-- A whisper to the player you target, when it is one of your side.
			TARGET = { name = "Mira", player = true }
			CLICK(f.report)
			eq("a player targeted: a whisper to him", entries(), "(Report to) | Say | Whisper: Mira | - | *5 lines | 10 lines | 25 lines")
			MENU_PICK("Whisper: Mira")
			check("whispered", #SENT == 6 and SENT[1][2] == "WHISPER" and SENT[1][3] == "Mira" and SENT[6][3] == "Mira", SENT[1] and SENT[1][2])
			SENT = {}
			TARGET = { name = "Mira", realm = "Azjol-Nerub Two", player = true }
			CLICK(f.report)
			MENU_PICK("Whisper: Mira-AzjolNerubTwo")
			eq("another realm's player by name and realm, the realm in one word", SENT[1] and SENT[1][3], "Mira-AzjolNerubTwo")
			SENT = {}
			for what, target in pairs({ ["a creature"] = { name = "Hogger" }, ["yourself"] = { name = "Tester", player = true, me = true }, ["a player of the other side"] = { name = "Grok", player = true, friend = false } }) do
				TARGET = target
				CLICK(f.report)
				eq(what .. " targeted: no whisper offered", entries(), "(Report to) | Say | - | *5 lines | 10 lines | 25 lines")
				CLOSE_MENUS()
			end
			TARGET = nil
		end
		-- What is counted: each as the meter writes it.
		ns.char.meter.view = "dps"
		ADVANCE(1.2, 0.2)
		reportTo("Say")
		eq("the amount a second first where that is what is counted", said(), "SAY: DPS, Hogger (1:40) | SAY: 1. Rani  205.1 (146 K) | SAY: 2. Tester  138.9 (99315) | SAY: 3. Pet  2 (1500) | SAY: 4. Mira  1.5 (1200) | SAY: 5. Olek  1 (900)")
		ns.char.meter.view = "interrupts"
		ADVANCE(1.2, 0.2)
		reportTo("Say")
		eq("a count alone", said(), "SAY: Interrupts, Hogger (1:40) | SAY: 1. Rani  3 | SAY: 2. Olek  1")
		ns.char.meter.view = "deaths"
		ADVANCE(1.2, 0.2)
		reportTo("Say")
		eq("deaths: who, and how far into the fight where the game says", said(), "SAY: Deaths, Hogger (1:40) | SAY: Olek  1:05 | SAY: Bo")
		ns.char.meter.view = "damage"
		-- Which fights: the one shown is the one named and reported.
		BY_ID[D][42] = { { "Tester", "DRUID", 4200, 42, true } }
		FIGHT(42, "Kobold") HIT()
		ADVANCE(0.3, 0.1)
		FIGHT_OVER(30)
		ADVANCE(3, 0.5)
		reportTo("Say")
		eq("the fight last fought, by its name", said(), "SAY: Damage Done, Kobold (0:30) | SAY: 1. Tester  4200 (42)")
		-- a fight the game gave no name: nothing stands for it in the first line, unless it is the one picked
		local numbered = PLAIN and "Fight 45" or "Combat 45"
		BY_ID[D][45] = { { "Tester", "DRUID", 300, 15, true } }
		FIGHT(45, "") HIT()
		ADVANCE(0.3, 0.1)
		FIGHT_OVER(20)
		ADVANCE(3, 0.5)
		reportTo("Say")
		eq("a fight the game gave no name: what is counted and its length", said(), "SAY: Damage Done (0:20) | SAY: 1. Tester  300 (15)")
		choose(f.when, PLAIN and numbered or (numbered .. "  0:20"))
		ADVANCE(0.3, 0.1)
		reportTo("Say")
		eq("picked from the list, by the number the list gives it", said(), "SAY: Damage Done, " .. numbered .. " (0:20) | SAY: 1. Tester  300 (15)")
		choose(f.when, PLAIN and "Hogger" or "Hogger  1:40")
		ADVANCE(0.3, 0.1)
		reportTo("Say")
		eq("a kept fight by its name and its length", said(), "SAY: Damage Done, Hogger (1:40) | SAY: " .. FIVE)
		choose(f.when, "Overall")
		ADVANCE(0.3, 0.1)
		reportTo("Say")
		eq("all the fights: no length", said(), "SAY: Damage Done, Overall | SAY: 1. Rani  200 K (150) | SAY: 2. Tester  120 K (90.5)")
		choose(f.when, PLAIN and "Hogger" or "Hogger  1:40")
		ADVANCE(0.3, 0.1)
		-- A fighter's abilities, when they are what the lines show.
		CLICK(rows()[2])
		ADVANCE(0.3, 0.1)
		reportTo("Say")
		eq("a fighter's abilities: whose, then each with its share", said(), "SAY: Tester: Damage Done, Hogger (1:40) | SAY: 1. Wrath  60000 (80.5)  60% | SAY: 2. Moonfire  30000 (40.2)  30% | SAY: 3. Claw (Cat)  9315 (18.2)  9%")
		CLICK(t1)
		COMMAND("report say")
		eq("with the meter away, its list is the fighters", said(), "SAY: Damage Done, Hogger (1:40) | SAY: " .. FIVE)
		CLICK(tab)
		ADVANCE(0.3, 0.1)
		CLICK(rows()[2])
		ADVANCE(0.3, 0.1)
		CLICK(f.crumb)
		ADVANCE(0.3, 0.1)
		reportTo("Say")
		eq("back to the fighters: the fighters again", said(), "SAY: Damage Done, Hogger (1:40) | SAY: " .. FIVE)
		-- The narrowest chat window the game allows: the words stay clear of each other, the fight's length gives way.
		c1:SetWidth(296)
		ADVANCE(1.2, 0.2)
		local line = { f.what, f.when, f.report, f.reset }
		local clear = f.reset:GetRight() <= f:GetRight()
		for i = 1, 3 do clear = clear and line[i]:GetRight() < line[i + 1]:GetLeft() end
		check("on the narrowest chat window the top line's words do not run into each other", clear, f.when:GetRight() .. " before " .. f.report:GetLeft())
		check("the fight's length is clear of Report, or gone", f.clock:GetText() == "" or f.clock:GetRight() < f.report:GetLeft(), f.clock:GetText())
		ns.char.meter.view = "avoidable"
		ADVANCE(1.2, 0.2)
		eq("with the longest name of what is counted, the fight's length gives way", f.clock:GetText(), "")
		ns.char.meter.view = "damage"
		c1:SetWidth(430)
		ADVANCE(1.2, 0.2)
		eq("and is back on a window with room", f.clock:GetText(), "1:40")
		-- What the game does not allow is said, not tried.
		CHAT_LOCKDOWN = true
		reportTo("Say")
		eq("while the game lets no add-on post in chat, nothing is tried", said() .. BLOCKED, "0")
		eq("and it is said", told(), "The game lets no add-on post in chat right now. Report after this fight or match.")
		CHAT_LOCKDOWN = false
		-- one number of a line hidden on its own (the game hides them all together; a line is read whole or not at all)
		local byID = C_DamageMeter.GetCombatSessionFromID
		C_DamageMeter.GetCombatSessionFromID = function(...)
			local s = byID(...)
			if s.combatSources[2] then s.combatSources[2].amountPerSecond = SECRET(138.9) end
			return s
		end
		reportTo("Say")
		eq("an amount a second hidden on its own: the list is not posted in part", said() .. told(), "The game is hiding these numbers right now. Report in a moment.")
		C_DamageMeter.GetCombatSessionFromID = byID
		reportTo("Say")
		eq("a report goes out", shown(f.report) .. " " .. #SENT, "Sent 6")
		SENT = {}
		CHAT_REFUSES = true
		reportTo("Say")
		eq("a report the game does not take raises nothing and says so", said() .. told(), "The game did not take the report.")
		eq("and the top line no longer says Sent, though the report before it went out a moment ago", shown(f.report), "Report")
		CHAT_REFUSES = false
		-- Whatever goes wrong in a report is a report that did not go out, never an error in the click.
		local min = math.min
		math.min = function() error("a fault") end
		local ran, fault = pcall(reportTo, "Say")
		math.min = min
		check("a fault inside a report raises nothing in the click", ran, fault)
		eq("and is said as a report not taken", said() .. told(), "The game did not take the report.")
		ADVANCE(1.2, 0.2)
		AVAILABLE = false
		reportTo("Say")
		eq("the game's meter off: nothing goes out, the game's own reason is given", said() .. told(), "Not kept in this place.")
		AVAILABLE = true
		-- A line of chat holds 255 bytes and no bar.
		local long = BY_ID[D][41][1][1]
		BY_ID[D][41][1][1] = string.rep("\195\169", 200)
		BY_ID[D][41][2][1] = "Te|ster"
		reportTo("Say")
		check("a line is cut to what chat holds, between two letters", #SENT == 6 and #SENT[2][1] <= 255 and #SENT[2][1] >= 253 and (#SENT[2][1] - 3) % 2 == 0, SENT[2] and #SENT[2][1])
		eq("and a bar is left out of it", SENT[3] and SENT[3][1], "2. Tester  99315 (138.9)")
		BY_ID[D][41][1][1], BY_ID[D][41][2][1] = long, "Tester"
		SENT = {}
		-- A fight the game has not filed yet: asked for now, the game would give the fight before it.
		choose(f.when, "Current")
		ADVANCE(0.3, 0.1)
		FILE_LIVE = false
		BY_ID[D][43] = { { "Tester", "DRUID", 500, 5, true } }
		FIGHT(43, "Wolf") HIT()
		ADVANCE(0.3, 0.1)
		FIGHT_OVER(10, false)
		ADVANCE(3, 0.5)
		reportTo("Say")
		eq("a fight just over that the game has not filed is not reported as the one before", said(), "")
		eq("it is said to wait", told(), "The game is still filing this fight. Report in a moment.")
		CLICK(t1)
		COMMAND("report say")
		eq("nor with the meter away", said() .. told(), "The game is still filing this fight. Report in a moment.")
		FILE()
		CLICK(tab)
		ADVANCE(1.2, 0.2)
		reportTo("Say")
		eq("once filed, it is the one reported", said(), "SAY: Damage Done, Wolf (0:10) | SAY: 1. Tester  500 (5)")
		FILE_LIVE = true
		ADVANCE(3, 0.5)
		-- The tab's menu has Report too: the meter need not be up.
		CLICK(t1)
		check("the chat is back", not M.Shown())
		GROUP = "party"
		if not PLAIN then
			CLICK(tab, "RightButton")
			eq("the tab's menu has Report, with the same choices", entries(MENU_FIND("Report")), "(Report to) | Say | Party | - | *5 lines | 10 lines | 25 lines")
			MENU_PICK("Party", MENU_PICK("Report"))
			check("picked there, the report goes out", #SENT == 2 and SENT[1][2] == "PARTY" and SENT[2][1] == "1. Tester  500 (5)", SENT[2] and SENT[2][1])
			check("the menu closes and the meter stays away", MENU == nil and not M.Shown())
			SENT = {}
		end
		-- The typed command: /grim report, where to and how many lines after it.
		COMMAND("report")
		eq("typed alone: to your group", said(), "PARTY: Damage Done, Wolf (0:10) | PARTY: 1. Tester  500 (5)")
		GROUP = nil
		COMMAND("report")
		eq("in no group: to say", said(), "SAY: Damage Done, Wolf (0:10) | SAY: 1. Tester  500 (5)")
		ns.char.meter.overall = true
		GUILDED = true
		COMMAND("report guild 1")
		eq("where to and how many lines", said(), "GUILD: Damage Done, Overall | GUILD: 1. Rani  200 K (150)")
		COMMAND("REPORT G")
		eq("in short, in capitals", said(), "GUILD: Damage Done, Overall | GUILD: 1. Rani  200 K (150) | GUILD: 2. Tester  120 K (90.5)")
		eq("a length typed once is not kept", ns.char.meter.lines, not PLAIN and 5 or nil)
		ns.char.meter.overall = nil
		COMMAND("report raid")
		eq("a group you are not in: nothing goes out, and it is said", said() .. told(), "You are not in a raid.")
		COMMAND("report target")
		eq("nobody targeted", said() .. told(), "Target a player of your side to whisper the report.")
		TARGET = { name = "Mira", player = true }
		COMMAND("report target 1")
		eq("a player targeted: whispered", said(), "WHISPER to Mira: Damage Done, Wolf (0:10) | WHISPER to Mira: 1. Tester  500 (5)")
		TARGET = nil
		COMMAND("report loud")
		eq("a word it does not know: how it is typed", said() .. told(), "Report to say, party, raid, instance, guild or target: /grim report raid 10.")
		BY_ID[D][44] = {}
		for i = 1, 40 do BY_ID[D][44][i] = { "Raider" .. i, "MAGE", 4100 - i * 100, 41 - i } end
		FIGHT(44, "Onyxia") HIT()
		ADVANCE(0.3, 0.1)
		FIGHT_OVER(300)
		ADVANCE(3, 0.5)
		COMMAND("report say 99")
		eq("forty fighters, 99 lines asked for: the first twenty-five", #SENT, 26)
		eq("the twenty-fifth last", SENT[26][1], "25. Raider25  1600 (16)")
		SENT = {}
		GUILDED = false
		eq("no action was blocked in all of it", BLOCKED, 0)
		eq("and nothing is left unsaid", #ERRORS, 0)
		check("nothing was printed", #PRINTS == 0, PRINTS[1])
		C_DamageMeter.ResetAllCombatSessions()
	end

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
