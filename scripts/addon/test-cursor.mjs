#!/usr/bin/env node
// The ring around the mouse cursor (UI/Cursor.lua), in the fake game (scripts/addon/fake): the whole add-on is loaded
// as the game loads it, then the test moves a mouse, frame by frame, at 20, 30, 60 and 144 frames a second. The ring
// must be there whenever the cursor is, in a fight and out of one, on the cursor at any interface scale, and always
// the same size and weight whatever the mouse does; go only while the game hides the cursor (a button held on the
// world, mouselook) and not blink for a click; and cost nothing when it is turned off. Light mode keeps it off;
// everyone else starts with it on.
//
//   node scripts/addon/test-cursor.mjs
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADDON, boot } from './fake/load.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const toc = readFileSync(path.join(here, '..', '..', 'addon', 'GrimoireForever', 'GrimoireForever.toc'), 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim().replace(/\\/g, '/'))
  .filter((l) => l && !l.startsWith('#'));

const GLOBALS = String.raw`
function UnitName() return "Tester" end
function UnitExists() return false end
function UnitGUID() return nil end
function UnitRace() return "Night Elf", "NightElf" end
function GetRealmName() return "Realm" end
function UnitClass() return "Druid", "DRUID" end
function UnitLevel() return 60 end
function UnitFactionGroup() return "Alliance" end
function GetMoney() return 0 end
UISpecialFrames = {}
C_AddOns = { IsAddOnLoaded = function() return false end }
strtrim = function(s) return (s:gsub("^%s+", ""):gsub("%s+$", "")) end
PRINTS = {}
print = function(...) local t = {} for i = 1, select("#", ...) do t[#t + 1] = tostring((select(i, ...))) end PRINTS[#PRINTS + 1] = table.concat(t, " ") end
SlashCmdList = {}
wipe = function(t) for k in pairs(t) do t[k] = nil end return t end

-- The mouse and the fight, as the test sets them. The game answers in pixels; the interface divides by its scale.
SCALE = 0.64
MOUSE_X, MOUSE_Y = 960, 540
COMBAT, LOOKING, BUTTON, OVER = false, false, nil, nil
ASKED = 0 -- how many times the add-on asked where the cursor is
WorldFrame = CreateFrame("Frame", "WorldFrame")
function GetCursorPosition() ASKED = ASKED + 1 return MOUSE_X, MOUSE_Y end
function InCombatLockdown() return COMBAT end
function IsMouselooking() return LOOKING end
function IsMouseButtonDown(b) return BUTTON ~= nil and (b == nil or b == BUTTON) end
function GetMouseFoci() return { OVER or WorldFrame } end
UIParent.GetEffectiveScale = function() return SCALE end

setmetatable(_G, { __index = function(_, k)
	if type(k) == "string" and (k:match("^Unit%u") or k:match("^Get%u") or k:match("^Is%u") or k:match("^Has%u") or k:match("^Can%u")) then
		return function() return nil end
	end
end })
`;

const TEST = String.raw`
local ns = NS
local fails, count = {}, 0
local function check(what, ok, detail) count = count + 1 if not ok then fails[#fails + 1] = what .. (detail and (": " .. tostring(detail)) or "") end end
local function eq(what, got, want) check(what, got == want, "got " .. tostring(got) .. ", want " .. tostring(want)) end
local function near(what, got, want, by) check(what, type(got) == "number" and math.abs(got - want) <= (by or 0.01), "got " .. tostring(got) .. ", want " .. tostring(want)) end
local STEP = 1 / FPS
local tag = " (" .. FPS .. " fps)"

local function ring() return rawget(_G, "GrimoireForeverCursor") end
local function shown() local f = ring() return f ~= nil and f:IsVisible() end
--- Lets the game run for a while with the mouse where it is.
local function wait(seconds) ADVANCE(seconds, STEP) end
--- The ring as it must always be: on the cursor, 52 wide, 85 in a hundred.
local function steady(what)
	local f = ring()
	if not (f and f:IsVisible()) then check(what .. ": there" .. tag, false) return end
	local x, y = f:GetCenter()
	local ok = math.abs(x - MOUSE_X / SCALE) < 0.01 and math.abs(y - MOUSE_Y / SCALE) < 0.01 and math.abs(f:GetWidth() - 52) < 0.01 and math.abs(f:GetHeight() - 52) < 0.01 and math.abs(f:GetAlpha() - 0.85) < 0.001
	check(what .. tag, ok, x .. "," .. y .. " " .. f:GetWidth() .. " " .. f:GetAlpha())
end
--- Moves the mouse by dx, dy interface units over a time, a frame at a time; the ring must be steady on every frame.
local wobbles = 0
local function move(dx, dy, seconds, hiddenNow)
	local n = math.max(1, math.floor(seconds / STEP + 0.5))
	for _ = 1, n do
		MOUSE_X, MOUSE_Y = MOUSE_X + dx * SCALE / n, MOUSE_Y + dy * SCALE / n
		ADVANCE(STEP, STEP)
		if not hiddenNow then
			local f = ring()
			local x, y = f:GetCenter()
			if not (f:IsVisible() and math.abs(x - MOUSE_X / SCALE) < 0.01 and math.abs(y - MOUSE_Y / SCALE) < 0.01 and math.abs(f:GetWidth() - 52) < 0.01 and math.abs(f:GetAlpha() - 0.85) < 0.001) then wobbles = wobbles + 1 end
		end
	end
end
local function shake(ways, far, each, dy)
	local dir = 1
	for _ = 1, ways do
		move(dir * far, dir * (dy or 0), each)
		dir = -dir
	end
end
local function calm() COMBAT, LOOKING, BUTTON, OVER = false, false, nil, nil wait(1) end

-- What a player starts with ----------------------------------------------------------------------------------------
eq("the ring is on to start with" .. tag, ns.db.cursorRing, WANT_ON)
check("the module is loaded", type(ns.Cursor) == "table" and type(ns.Cursor.Update) == "function" and type(ns.Cursor.Toggle) == "function")
if not WANT_ON then
	-- Light mode: nothing runs, nothing is asked, and the mode stays Light.
	ASKED = 0
	COMBAT = true
	MOUSE_X = MOUSE_X + 100
	wait(1)
	check("Light mode: no ring, in combat or out", not shown())
	eq("Light mode: the cursor is never asked for", ASKED, 0)
	eq("Light mode is still Light mode", ns.ModeOf(), "light")
	COMBAT = false
	-- Turned on by hand, it works.
	SlashCmdList.GRIMOIREFOREVER("cursor")
	eq("/grim cursor turns it on", ns.db.cursorRing, true)
	check("it says so", tostring(PRINTS[#PRINTS]):find("cursor ring on", 1, true) ~= nil, PRINTS[#PRINTS])
	wait(0.5)
	check("then it shows", shown())
	RESULT = { count = count, fails = fails }
	return
end

-- Always there -----------------------------------------------------------------------------------------------------
calm()
steady("out of combat, with a still mouse, the ring is on the cursor")
check("the cursor is watched" .. tag, ASKED > 0)
local f = ring()
check("the ring exists" .. tag, f ~= nil)
eq("it takes no click", f:IsMouseEnabled(), false)
eq("it draws over the rest", f._strata, "TOOLTIP")
eq("it hangs on the interface, so it hides with it", f:GetParent(), UIParent)
check("the ring's picture", type(f.ring._tex) == "string" and f.ring._tex:find("Media\\Cursor.tga", 1, true) ~= nil, f.ring._tex)
check("the shade's picture", type(f.shade._tex) == "string" and f.shade._tex:find("Media\\CursorShade.tga", 1, true) ~= nil, f.shade._tex)
local r, g, b = f.shade:GetVertexColor()
check("the shade is black", r == 0 and g == 0 and b == 0)
eq("the shade is under the ring", f.shade:GetDrawLayer(), "BACKGROUND")
eq("the ring is over the shade", f.ring:GetDrawLayer(), "ARTWORK")

COMBAT = true
wait(0.5)
steady("in combat: the same ring")
COMBAT = false
wait(STEP)
steady("the frame combat ends: the same ring")
wait(0.5)
steady("after combat: the same ring")

-- It follows, and nothing the mouse does changes it
wobbles = 0
move(300, -120, 0.4)
move(900, 300, 0.12) -- a fast straight move
shake(8, 160, 0.1) -- a shake
shake(12, 12, 0.04) -- a tremble
shake(6, 200, 0.5) -- a slow to-and-fro
shake(4, 0, 0.1, 180) -- up and down
COMBAT = true
shake(8, 160, 0.1)
move(-700, 200, 0.2)
COMBAT = false
eq("it is on the cursor, 52 wide and 85 in a hundred on every frame of every move" .. tag, wobbles, 0)

-- another interface scale
SCALE = 1
wait(STEP)
steady("at another interface scale")
SCALE = 0.64
wait(STEP)
steady("and back")

-- a still mouse costs no move of the ring
local moves = 0
local setPoint = f.SetPoint
f.SetPoint = function(...) moves = moves + 1 return setPoint(...) end
wait(1)
eq("a still mouse moves nothing" .. tag, moves, 0)
MOUSE_X = MOUSE_X + 10
wait(STEP)
eq("a move of the mouse moves it once" .. tag, moves, 1)
f.SetPoint = nil
steady("on the cursor after that")

-- The game hides the cursor: the ring goes with it -------------------------------------------------------------------
-- A click is shorter than the wait: the ring does not blink.
local blinks = 0
local function click(button, seconds)
	BUTTON, OVER = button, nil
	for _ = 1, math.max(1, math.floor(seconds / STEP + 0.5)) do ADVANCE(STEP, STEP) if not shown() then blinks = blinks + 1 end end
	BUTTON = nil
	ADVANCE(STEP, STEP) if not shown() then blinks = blinks + 1 end
end
for _ = 1, 5 do click("LeftButton", 0.08) wait(0.1) click("RightButton", 0.1) wait(0.05) end
eq("ten clicks on the world: not one blink" .. tag, blinks, 0)
blinks = 0
LOOKING = true -- a right-click, as the game reports it: mouselook for the time of the click
for _ = 1, math.max(1, math.floor(0.1 / STEP + 0.5)) do ADVANCE(STEP, STEP) if not shown() then blinks = blinks + 1 end end
LOOKING = false
ADVANCE(STEP, STEP)
eq("a right-click's short mouselook: no blink" .. tag, blinks, 0)

LOOKING = true
wait(0.3)
check("mouselook held: the ring is gone" .. tag, not shown())
wait(2)
check("and stays gone as long as it lasts" .. tag, not shown())
LOOKING = false
wait(STEP)
steady("back on the frame the cursor is back")

BUTTON, OVER = "LeftButton", nil
wait(0.3)
check("the left button held on the world: gone" .. tag, not shown())
BUTTON = nil
wait(STEP)
steady("released: back at once")
BUTTON, OVER = "RightButton", nil
wait(0.3)
check("the right button held on the world: gone" .. tag, not shown())
-- the game may park the cursor elsewhere while it hides it, and put it back
MOUSE_X = MOUSE_X + 300
wait(0.2)
check("still gone while the game holds the cursor" .. tag, not shown())
MOUSE_X = MOUSE_X - 300
BUTTON = nil
wait(STEP)
steady("back where the cursor is")

local panel = CreateFrame("Frame", nil, UIParent)
BUTTON, OVER = "LeftButton", panel
wait(0.5)
steady("a button held on a window hides nothing")
OVER = nil -- the drag leaves the window: the press began on it
move(120, 40, 0.3)
steady("nor when that drag goes over the world")
BUTTON = nil
wait(STEP)
-- a press that began on the world stays one over a window
BUTTON, OVER = "LeftButton", nil
wait(STEP)
OVER = panel
wait(0.3)
check("a press that began on the world hides it, whatever lies under it after" .. tag, not shown())
BUTTON, OVER = nil, nil
wait(STEP)
steady("released: back")
-- both buttons, then one let go
BUTTON = "LeftButton"
wait(0.3)
BUTTON = "RightButton"
wait(0.3)
check("one button let go, the other still down: gone" .. tag, not shown())
BUTTON = nil
wait(STEP)
steady("both up: back")

-- The interface hidden (Alt+Z): the ring with it
UIParent:Hide()
check("the interface hidden, the ring is hidden" .. tag, not shown())
UIParent:Show()
wait(STEP)
steady("and back with it")

-- Turned off ------------------------------------------------------------------------------------------------------
check("Options lists it", (function()
	for _, feature in ipairs(ns.FEATURES) do
		if feature[2][1] == "cursorRing" then return feature[1] == "Ring around the mouse cursor" and not feature.light and type(feature[3]) == "function" end
	end
end)() == true)
eq("the mode is what the settings make it", ns.ModeOf(), WANT_MODE)
local n = #PRINTS
SlashCmdList.GRIMOIREFOREVER("cursor")
eq("/grim cursor turns it off", ns.db.cursorRing, false)
check("it says so", tostring(PRINTS[n + 1]):find("cursor ring off", 1, true) ~= nil, PRINTS[n + 1])
check("the ring is gone at once" .. tag, not shown())
ASKED = 0
COMBAT = true
MOUSE_X = MOUSE_X + 50
wait(1)
check("off: no ring, in combat or out" .. tag, not shown())
eq("off: the cursor is not asked for any more" .. tag, ASKED, 0)
eq("off, the settings are no longer Complete", ns.ModeOf(), nil)
COMBAT = false
SlashCmdList.GRIMOIREFOREVER("cursor")
eq("/grim cursor turns it back on", ns.db.cursorRing, true)
check("it says so", tostring(PRINTS[#PRINTS]):find("cursor ring on", 1, true) ~= nil, PRINTS[#PRINTS])
wait(STEP)
steady("and it is back on the cursor")
-- from Options: the switch's own redraw
ns.db.cursorRing = false
for _, feature in ipairs(ns.FEATURES) do if feature[2][1] == "cursorRing" then feature[3]() end end
check("turned off in Options, it is gone" .. tag, not shown())
ns.db.cursorRing = true
for _, feature in ipairs(ns.FEATURES) do if feature[2][1] == "cursorRing" then feature[3]() end end
wait(STEP)
steady("turned on in Options, it is back")
-- the setting changed behind its back: the ring notices on its own, and stops asking
ns.db.cursorRing = false
wait(STEP)
check("the setting changed elsewhere: gone on the next frame" .. tag, not shown())
ASKED = 0
wait(0.5)
eq("and the cursor is no longer asked for" .. tag, ASKED, 0)
ns.db.cursorRing = true
ns.UpdateCursor()
wait(STEP)
steady("on again")
-- Light mode turns it off, Complete turns it on
ns.SetMode("light")
eq("Light mode turns the ring off", ns.db.cursorRing, false)
check("and it is gone" .. tag, not shown())
ns.SetMode("complete")
eq("Complete mode turns it on", ns.db.cursorRing, true)
wait(STEP)
steady("and it is back")

-- A frame that takes no time, or a game that does not say where the cursor is, breaks nothing
local ok = pcall(function()
	ADVANCE(0, 0)
	local was = GetCursorPosition
	GetCursorPosition = function() return nil end
	wait(0.2)
	GetCursorPosition = was
	wait(0.2)
end)
check("no error when the game gives no position" .. tag, ok)
steady("and the ring is where it was")
eq("the help lists the command", (function()
	local n = #PRINTS
	SlashCmdList.GRIMOIREFOREVER("help")
	for i = n + 1, #PRINTS do if tostring(PRINTS[i]):find("/grim cursor", 1, true) then return true end end
	return false
end)(), true)

RESULT = { count = count, fails = fails }
`;

let total = 0;
let failed = 0;
function suite(name, fps, before, wantOn, mode = 'complete') {
  const { run, get, addon } = boot();
  run(GLOBALS, 'globals');
  if (before) run(before, 'saved');
  addon(toc);
  run(`FIRE("ADDON_LOADED", "GrimoireForever") FIRE("PLAYER_LOGIN") FPS = ${fps} WANT_ON = ${wantOn} WANT_MODE = ${mode ? `"${mode}"` : 'nil'}`, 'login');
  run(TEST, `cursor ${name}`);
  const count = Number(get('RESULT.count'));
  const fails = Number(get('#RESULT.fails'));
  total += count;
  failed += fails;
  for (let i = 1; i <= fails; i++) console.log(`  FAIL [${name}] ${get(`RESULT.fails[${i}]`)}`);
  console.log(`${name}: ${count - fails} of ${count} passed`);
}

suite('new player, 60 fps', 60, null, true);
suite('new player, 30 fps', 30, null, true);
suite('new player, 144 fps', 144, null, true);
suite('new player, 20 fps', 20, null, true);
suite('Complete mode before the update', 60, 'GrimoireForeverDB = { mode = "complete", killBar = true }', true);
suite('own settings before the update', 60, 'GrimoireForeverDB = { killBar = false }', true, null);
suite('Light mode before the update', 60, 'GrimoireForeverDB = { mode = "light", guidePin = false, guideAuto = false, rareAlerts = false, killBar = false, merchant = false, meterTab = false }', false, 'light');

// The pictures the ring asks for are in the add-on.
for (const f of ['Media/Cursor.tga', 'Media/CursorShade.tga']) {
  total++;
  if (!existsSync(path.join(ADDON, f))) {
    failed++;
    console.log(`  FAIL ${f} is missing`);
  }
}
// Both lists of files name the module, after what it needs.
for (const t of ['GrimoireForever.toc', 'GrimoireForever_Camelot.toc']) {
  const lines = readFileSync(path.join(ADDON, t), 'utf8').split(/\r?\n/).map((l) => l.trim());
  total++;
  if (!(lines.indexOf('UI\\Cursor.lua') > lines.indexOf('Core.lua') && lines.indexOf('UI\\Cursor.lua') < lines.indexOf('UI\\About.lua'))) {
    failed++;
    console.log(`  FAIL ${t} does not list UI\\Cursor.lua between Core.lua and UI\\About.lua`);
  }
}

console.log(`cursor: ${total - failed} of ${total} checks passed`);
process.exit(failed ? 1 : 0);
