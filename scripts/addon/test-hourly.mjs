#!/usr/bin/env node
// Tests the add-on's experience and gold per hour (Hourly.lua and its pill, UI/HourlyPill.lua) in a Lua VM (fengari)
// against the strict fake game (fake/game.lua): a clock that only the test moves, the player's experience bar, level
// and money as the game answers for them, and the two events that say they changed. The test plays a session:
// experience gained, a level gained, money earned and spent, a reload, a long absence, a computer that slept; it
// clicks and drags the pill, reads its tooltip, turns it off and on from Options and from /grim hour, and starts the
// add-on in Light mode, where the pill stays away. A number the game keeps secret in a fight is never read: the fake
// fails on any arithmetic or comparison with one.
//
//   node scripts/addon/test-hourly.mjs
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { boot, ADDON } from './fake/load.mjs';

for (const MODE of ['complete', 'light']) {
const { run, get, addon } = boot();
run(`MODE = "${MODE}"`, 'mode');

run(String.raw`
XP, XPMAX, LEVEL, MONEY = 1000, 2000, 42, 50000
function UnitXP(unit) if unit ~= "player" then error("UnitXP: " .. tostring(unit)) end return XP end
function UnitXPMax(unit) if unit ~= "player" then error("UnitXPMax: " .. tostring(unit)) end return XPMAX end
function UnitLevel() return LEVEL end
function GetMaxPlayerLevel() return 60 end
function GetMoney() return MONEY end
function UnitName() return "Tester" end
function GetRealmName() return "Realm" end
function UnitClass() return "Mage", "MAGE" end
function UnitFactionGroup() return "Alliance" end
C_AddOns = { IsAddOnLoaded = function() return false end }
C_CurrencyInfo = { GetCoinTextureString = function(c) return "$" .. c end }
PRINTS = {}
print = function(...) local t = {} for i = 1, select("#", ...) do t[#t + 1] = tostring((select(i, ...))) end PRINTS[#PRINTS + 1] = table.concat(t, " ") end
if MODE == "light" then GrimoireForeverDB = { mode = "light" } end
`, 'game');

addon(['Core.lua', 'UI/Widgets.lua', 'UI/Kit.lua', 'Hourly.lua', 'UI/HourlyPill.lua']);

run(String.raw`
local ns, H = NS, NS.Hourly
local fails, count = {}, 0
local function check(what, ok, detail) count = count + 1 if not ok then fails[#fails + 1] = what .. (detail and (": " .. tostring(detail)) or "") end end
local function eq(what, got, want) check(what, got == want, "got " .. tostring(got) .. ", want " .. tostring(want)) end
local function near(what, got, want) check(what, type(got) == "number" and math.abs(got - want) < 0.5, "got " .. tostring(got) .. ", want " .. tostring(want)) end
local function said(text) for _, p in ipairs(PRINTS) do if p:find(text, 1, true) then return true end end return false end
local function tipHas(text) for i = 2, #TIP do if type(TIP[i]) == "string" and TIP[i]:find(text, 1, true) then return true end end return false end
local function tipText() local t = {} for i = 2, #TIP do t[#t + 1] = tostring(TIP[i]) end return table.concat(t, " | ") end
local function xp(to, max) XP = to if max then XPMAX = max end FIRE("PLAYER_XP_UPDATE", "player") end
local function money(to) MONEY = to FIRE("PLAYER_MONEY") end
-- A click as the game hands it to a frame that is no button: the press and the release, on what is on top there.
local function press(f, button)
	if not f:IsVisible() then error("press: the pill is not visible", 2) end
	local x, y = f:GetCenter()
	if TOPMOST(x, y) ~= f then error("press: something is over the pill", 2) end
	f:GetScript("OnMouseUp")(f, button or "LeftButton")
end

FIRE("ADDON_LOADED", "GrimoireForever")
FIRE("PLAYER_LOGIN")
local pill = GrimoireForeverHourly

if MODE == "light" then
	-- Light mode: the pill came with 1.0.17 and stays away for those who chose the essentials.
	eq("Light mode: the setting starts off", ns.db.hourly, false)
	check("Light mode: no pill is built", pill == nil)
	xp(1500) money(60000) ADVANCE(120)
	check("Light mode: nothing is counted", ns.char.hourly == nil or ns.char.hourly.at == nil)
	SlashCmdList.GRIMOIREFOREVER("hour")
	pill = GrimoireForeverHourly
	check("Light mode: /grim hour turns it on", ns.db.hourly == true and pill ~= nil and pill:IsVisible())
	check("and says so", said("experience and gold per hour: on"))
	xp(1800) ADVANCE(120)
	near("and counts from then on, not from before", H.Count().xp, 300)
else
	-- The pill, at login --------------------------------------------------------------------------------------------
	check("the pill is built and shown", pill ~= nil and pill:IsVisible())
	local x, y = pill:GetCenter()
	check("under Sayge's timer until it is moved: left of the middle, near the top", x and x < SCREEN_W / 2 and x > SCREEN_W / 2 - 240 and y > SCREEN_H - 80 and y < SCREEN_H - 40, tostring(x) .. ", " .. tostring(y))
	eq("it shows experience first", pill.view, "xp")
	eq("and no rate in the first minute", pill.value:GetText(), "")
	check("it says when the rate comes", pill.label:GetText():find("^rate in %d+ s$") ~= nil, pill.label:GetText())
	ADVANCE(30)
	xp(1600)
	eq("experience gained is counted", H.Count().xp, 600)
	eq("but half a minute gives no rate", H.Count().xpRate, nil)
	eq("nor does the pill show one", pill.value:GetText(), "")
	OVER(pill)
	check("its tooltip says the rates come after the first minute", tipHas("after the first minute"), tipText())
	OVER(nil)
	ADVANCE(90)
	near("two minutes in: the time played", H.Count().played, 120)
	near("600 experience in two minutes is 18,000 an hour", H.Count().xpRate, 18000)
	eq("the pill says so", pill.value:GetText(), "18.0k")
	near("400 experience to the level at that pace: 80 seconds", H.ToLevel(), 80)
	OVER(pill)
	check("the tooltip has the time counted", tipHas("Counting for 2 min."), tipText())
	check("the experience and its rate", tipHas("600 experience") and tipHas("18.0k an hour"), tipText())
	check("the time to the next level", tipHas("Next level in 1 min at this pace."), tipText())
	check("the gold line, with nothing gained", tipHas("Gold   $0"), tipText())
	check("and what a click does", tipHas("Click: experience or gold.") and tipHas("Right-click: begin the count again."), tipText())
	OVER(nil)

	-- A level gained: the rest of the old level and what the new one holds ------------------------------------------
	LEVEL = 43
	xp(100, 2400)
	eq("a level gained counts both parts", H.Count().xp, 600 + 400 + 100)
	xp(100)
	eq("an event with nothing new adds nothing", H.Count().xp, 1100)
	XP = 900
	FIRE("PLAYER_XP_UPDATE", "target")
	eq("another unit's experience is not yours", H.Count().xp, 1100)
	xp(900)
	eq("yours is, at the next event", H.Count().xp, 1900)

	-- In a fight the game may keep a number secret: it is not read, and nothing is lost ---------------------------------
	local real = XP
	XP = SECRET(1200)
	local ok, err = pcall(FIRE, "PLAYER_XP_UPDATE", "player")
	check("a secret value is not read", ok, err)
	eq("and nothing is counted from it", H.Count().xp, 1900)
	xp(1300)
	eq("the next plain value counts everything since the last one", H.Count().xp, 1900 + 400)
	local m = MONEY
	MONEY = SECRET(1)
	ok, err = pcall(FIRE, "PLAYER_MONEY")
	check("secret money is not read either", ok, err)
	MONEY = m

	-- Money: earned and spent, and the net -------------------------------------------------------------------------
	money(53000)
	money(51000)
	local c = H.Count()
	eq("money earned", c.earned, 3000)
	eq("money spent", c.spent, 2000)
	eq("the net", c.net, 1000)
	press(pill)
	eq("a click turns the pill to gold", pill.view, "gold")
	eq("the setting is the character's", ns.char.hourly.view, "gold")
	ADVANCE(1)
	local rate = H.Count().goldRate
	near("1,000 copper over the time played", rate, 1000 / H.Count().played * 3600)
	check("the rate is over a gold", rate >= 10000, rate)
	eq("the pill shows it to the silver, in plain letters", pill.value:GetText(), ns.Hourly.Plain(rate, true))
	check("with no coin picture", not pill.value:GetText():find("%$"), pill.value:GetText())
	OVER(pill)
	check("the tooltip has what was earned and what was spent", tipHas("Earned $3000, spent $2000."), tipText())
	OVER(nil)
	money(1000)
	ADVANCE(1)
	check("more spent than earned: the rate is under zero", H.Count().goldRate < 0)
	check("the pill shows the sign", pill.value:GetText():sub(1, 1) == "-", pill.value:GetText())
	local r, g, b = pill.value:GetTextColor()
	check("in red", math.abs(r - ns.RGB.red[1]) < 0.01 and math.abs(g - ns.RGB.red[2]) < 0.01, tostring(r) .. " " .. tostring(g))
	press(pill)
	eq("a second click turns it back to experience", pill.view, "xp")
	r = pill.value:GetTextColor()
	check("in white again", math.abs(r - ns.RGB.white[1]) < 0.01)

	-- What the pill writes -------------------------------------------------------------------------------------------
	eq("999", H.Short(999), "999")
	eq("1,000", H.Short(1000), "1.0k")
	eq("45,234", H.Short(45234), "45.2k")
	eq("125,000", H.Short(125000), "125k")
	eq("1,250,000", H.Short(1250000), "1.25M")
	eq("a rate of a gold or more is given to the silver", H.Coins(123456, true), "$123500")
	eq("a rate under a gold keeps its copper", H.Coins(9876, true), "$9876")
	eq("an amount keeps its copper", H.Coins(123456), "$123456")
	eq("a loss has its sign", H.Coins(-123456, true), "-$123500")
	eq("nothing has none", H.Coins(0), "$0")
	eq("the pill's letters: gold and silver", H.Plain(123456), "12g 34s")
	eq("a rate of a gold or more, to the silver", H.Plain(123456, true), "12g 35s")
	eq("silver and copper", H.Plain(4012), "40s 12c")
	eq("copper alone", H.Plain(8), "8c")
	eq("whole gold says no silver", H.Plain(250000), "25g")
	eq("a hundred gold or more: gold alone", H.Plain(1505000, true), "150g")
	eq("a loss has its sign there too", H.Plain(-250000, true), "-25g")
	eq("and nothing is 0c", H.Plain(0), "0c")
	eq("an hour and a bit", H.Span(4320), "1 h 12 min")
	eq("minutes", H.Span(130), "2 min")
	eq("seconds", H.Span(40), "under a minute")

	-- A right-click begins the count again ------------------------------------------------------------------------------
	press(pill, "RightButton")
	c = H.Count()
	check("everything is back to nothing", c.xp == 0 and c.earned == 0 and c.spent == 0 and c.played == 0)
	eq("the pill waits for its first minute again", pill.value:GetText(), "")
	check("and chat says so", said("the count per hour begins again."))
	xp(1400)
	eq("the new count starts from what you have now", H.Count().xp, 100)

	-- Dragging: the tooltip steps aside while a button is held, the place is kept, and letting go is no click ----------
	OVER(pill)
	pill:GetScript("OnEnter")(pill)
	check("the tooltip is up before the button goes down", GameTooltip:IsShown())
	pill:GetScript("OnMouseDown")(pill, "LeftButton")
	check("a button held on the pill hides its tooltip", not GameTooltip:IsShown())
	pill:GetScript("OnUpdate")(pill, 1.1)
	check("and the tooltip stays away while it is held", not GameTooltip:IsShown())
	pill:GetScript("OnDragStart")(pill)
	pill:ClearAllPoints()
	pill:SetPoint("CENTER", UIParent, "BOTTOMLEFT", 400, 300)
	pill:GetScript("OnDragStop")(pill)
	pill:GetScript("OnMouseUp")(pill, "LeftButton")
	eq("the button let go after a drag does not turn the pill", pill.view, "xp")
	check("the place is remembered", ns.db.hourlyPos and ns.db.hourlyPos[1] == 400 and ns.db.hourlyPos[2] == 300, ns.db.hourlyPos and (ns.db.hourlyPos[1] .. ", " .. ns.db.hourlyPos[2]))
	press(pill)
	eq("the next click does", pill.view, "gold")
	press(pill)

	-- A reload, or a few minutes away: the count goes on, and time away is not played -------------------------------
	ADVANCE(100)
	local before = H.Count()
	ns.char.hourly.seen = time() - 300
	XP = 1900 -- what changed while away is no gain of the count's
	H.Update()
	c = H.Count()
	eq("five minutes away: the experience stands", c.xp, before.xp)
	near("and so does the time played", c.played, before.played)
	xp(2000)
	eq("the count goes on from what you came back with", H.Count().xp, before.xp + 100)

	-- Fifteen minutes away and more: a new count --------------------------------------------------------------------
	ns.char.hourly.seen = time() - 901
	H.Update()
	c = H.Count()
	check("a long absence begins a new count", c.xp == 0 and c.played == 0 and c.earned == 0)

	-- A clock that jumps (the computer slept) adds no hours ----------------------------------------------------------
	ADVANCE(10)
	NOW = NOW + 7200
	ADVANCE(1)
	check("two hours asleep count for a minute at most", H.Count().played <= 10 + 60 + 1.5, H.Count().played)

	-- The last level: gold alone -----------------------------------------------------------------------------------
	LEVEL, XPMAX, XP = 60, 0, 0
	FIRE("PLAYER_XP_UPDATE", "player")
	ns.char.hourly.view = "xp"
	H.Update()
	ADVANCE(1)
	eq("at the last level the pill shows gold", pill.view, "gold")
	press(pill)
	eq("and a click changes nothing", pill.view, "gold")
	eq("no time to a level", H.ToLevel(), nil)
	OVER(pill)
	check("the tooltip says why", tipHas("gains no more experience"), tipText())
	check("and offers no click", not tipHas("Click: experience or gold."), tipText())
	OVER(nil)
	PRINTS = {}
	SlashCmdList.GRIMOIREFOREVER("xp")
	check("/grim xp says there is none to show", said("gains no more experience"))
	LEVEL, XPMAX, XP = 43, 2400, 500
	H.Update()

	-- Off and on ---------------------------------------------------------------------------------------------------
	PRINTS = {}
	SlashCmdList.GRIMOIREFOREVER("hour")
	check("/grim hour turns it off", ns.db.hourly == false and not pill:IsVisible())
	check("and says so", said("experience and gold per hour: off."))
	local was = ns.char.hourly.xp
	xp(900) money(90000) ADVANCE(120)
	check("off: nothing is counted", H.Count() == nil)
	SlashCmdList.GRIMOIREFOREVER("hour")
	check("/grim hour turns it on again", ns.db.hourly == true and pill:IsVisible())
	c = H.Count()
	check("with a new count", c and c.xp == 0 and c.earned == 0 and c.played == 0)
	xp(1000)
	eq("that counts from now", H.Count().xp, 100)
	ns.db.hourly = false
	ns.UpdateHourly()
	check("Options turns it off", not pill:IsVisible() and H.Count() == nil)
	ns.db.hourly = true
	ns.UpdateHourly()
	check("and on", pill:IsVisible() and H.Count() ~= nil)
	ADVANCE(70)
	xp(1500)
	PRINTS = {}
	SlashCmdList.GRIMOIREFOREVER("hour reset")
	check("/grim hour reset begins the count again", H.Count().xp == 0 and H.Count().played == 0 and said("begins again"))
	SlashCmdList.GRIMOIREFOREVER("gold")
	eq("/grim gold shows gold", pill.view, "gold")
	SlashCmdList.GRIMOIREFOREVER("xp")
	eq("/grim xp shows experience", pill.view, "xp")
	SlashCmdList.GRIMOIREFOREVER("hour reset")
	ns.db.hourly = false
	H.Update()
	SlashCmdList.GRIMOIREFOREVER("hour reset")
	check("/grim hour reset turns it on if it was off", ns.db.hourly == true and pill:IsVisible() and H.Count() ~= nil)

	-- The pill is as wide as its words ---------------------------------------------------------------------------------
	ADVANCE(1)
	local w = pill:GetWidth()
	check("the pill fits its label and its value", w >= pill.label:GetStringWidth() + pill.value:GetStringWidth() + 20 and w < 260, w)
end

if #fails > 0 then
	RESULT = #fails .. " of " .. count .. " checks failed:\n  " .. table.concat(fails, "\n  ")
else
	RESULT = "ok: " .. count .. " checks passed"
end
`, 'tests');

const result = get('RESULT');
console.log(`${MODE}: ${result}`);
if (!result.startsWith('ok')) process.exitCode = 1;
}

// Both load orders name the two files, the count before its pill, and both after Core.
for (const t of ['GrimoireForever.toc', 'GrimoireForever_Camelot.toc']) {
  const lines = readFileSync(path.join(ADDON, t), 'utf8').split(/\r?\n/).map((l) => l.trim());
  const at = (f) => lines.indexOf(f);
  if (!(at('Core.lua') >= 0 && at('Hourly.lua') > at('Core.lua') && at('UI\\HourlyPill.lua') > at('Hourly.lua') && at('UI\\HourlyPill.lua') > at('UI\\Widgets.lua') && at('UI\\About.lua') > at('Hourly.lua'))) {
    console.log(`${t}: Hourly.lua and UI\\HourlyPill.lua are not in their place`);
    process.exitCode = 1;
  }
}
