-- A damage meter in a tab of the chat window: who did how much, this fight, over all of them, or in any fight the
-- game has kept since its meter was last reset, as bars in each class's colour, where the chat's lines are; a click
-- on a line lists that fighter's abilities. The numbers are the game's own (C_DamageMeter, the data behind its
-- Damage Meter window): an add-on may no longer read the combat log, and in a fight the game hands these numbers over
-- as values an add-on can show but not read. So nothing here adds, compares or sorts them: each is passed straight to
-- the text and the bar that draw it, in the order the game gives the list.
--
-- The tab sits after the chat window's last tab and looks like one, but it is Grimoire's own button, and the meter is
-- Grimoire's own frame over the chat's place: the chat's windows are not added to or changed (a real chat window made by
-- an add-on runs the chat's code as the add-on, which is how typed commands get blocked). While the meter is up the
-- chat's lines are only made unseen, and come back with any chat tab.
--
-- The meter stands in the chat tabs' layer, one above the chat windows', and takes the mouse over all of its place.
-- A chat window is raised over everything in its own layer each time something of it is clicked, it has a button
-- under all of it that takes every click when it is not the window last typed in, and its unseen lines keep their
-- links: a meter in that layer, or one that let clicks through, loses its clicks to the chat behind it.
--
-- The top line is text and no art: what is counted and which fights, each with a small chevron, are the game's own
-- dropdown buttons bare of their art (Blizzard_Menu's: a press opens the game's menu under the text), how long the
-- fight shown has lasted stands after them, and Report and Reset stand at the right end. A right-click on the tab
-- offers the same in the game's own menu. On a client without those buttons the two are words that a click moves to
-- the next choice. What is counted: what the game's own meter counts, in its order. Which fights: this one, all of them, then
-- every fight the game has kept since the last reset, newest first, by the game's name for it and how long it lasted.
--
-- "Current" is the fight being fought and, after it, the fight last fought. The game's own window asks the game for its
-- "current" fight only when the game says that fight changed, and keeps on screen what it drew when the fight ended.
-- Asked at any other time, between two fights, the game does not answer with the last fight (all the fights together
-- were seen under "Current"). So the game's "current" is asked for only while the game is changing a fight's numbers,
-- and the fight is asked for by the game's own number for it from then on.
--
-- A click on a line (either button, as in the game's window) lists that fighter's abilities for what is counted, in
-- the fight shown: the game's own breakdown (the one its window opens beside itself), each ability with its icon, its
-- amount, its amount a second and, out of a fight, its share. A line on top says whose they are and takes back to the
-- fighters, as does a right-click. What is counted and which fights can be changed while a fighter's abilities are up.
--
-- The look stands between two that were tried: text as large as a large chat's (18) on bars with no room between
-- them shouted, and small text on pale bars said nothing. Everything is written in the chat window's own font, white
-- with a thin outline as the game writes its own meter's lines, at the chat's size but never larger than 15. Each
-- line is a bar in the class's own colour, a little darker and seen through a little, under a shade that is
-- strongest at its bottom and gone at its top (which gives the bar some depth), with a gap before the next; it is
-- as long as the amount is against the largest.
local _, ns = ...
local K = ns.Kit

local M = {}
ns.Meter = M

local DM = C_DamageMeter
local UI = ns.UI
local GAP, PAD = 2, 7 -- between two lines; a line is as tall as its text and this
local SMALLEST, LARGEST = 12, 15 -- the text is the chat's size between these: a smaller chat's, never a larger one's
local HEAD_LARGEST = 14 -- the top line's text stops here
local GOLD, WHITE, QUIET, WARM = { 1, 0.82, 0 }, { 1, 1, 1 }, { 0.72, 0.72, 0.72 }, { 1, 0.5, 0.35 }
-- A class colour as a bar: the class's own colour this bright, seen through this much, and the shade over the line
-- this strong at its bottom.
local LIT, SEEN, SHADE = 0.62, 0.92, 0.4
local TICK = 1 -- seconds between two drawings while the game says nothing
local SOON = 0.15 -- the game said its numbers changed: they are drawn this soon after (many changes, one drawing)
local LIVE_FOR = 2.5 -- a fight counts as being fought for this long after the game last changed its numbers
local HOLD_FOR = 10 -- after a fight, what is drawn stays for this long at most while the game has not filed the fight
local LOG_KEEP = 60 -- lines of the record below that are kept
local SAID_FOR = 2 -- seconds the top line says that a report went out

local frame, tab
local rows = {}
local offset = 0
local fontFile, fontSize = nil, 14
local rowHeight = 14 + PAD
local headSize, head = 14, 14 + 12 -- the top line's text and its height
local dimmed -- the chat window whose lines are unseen while the meter is up
local armedAt -- when Reset was first clicked: a second click within three seconds resets
local sentAt -- when a report last went out
local picked -- a fight the game has kept, by the game's number for it: nil while this fight or all of them is shown
local who -- the fighter whose abilities were asked for ({ guid, creature, name, class, back }): nil for the fighters
local up = false -- that fighter's abilities are what the lines show (not while deaths are counted: those have none)
-- The fight the game's meter is filling: id, the game's number for it (nil until the game gives it); at, when the game
-- last changed a number of it; ended, when it was seen to be over.
local live = {}
local evented = false -- the client says when its meter's numbers change
local dirty = false -- they changed: draw soon
local fresh = false -- the game has just said so: the drawing that follows may ask for the game's "current" fight
local wasFighting = false
local held -- what the lines show while they are the fight being fought's (see draw): nil when they are anything else
local heldFrom -- and where those lines were read from
local refresh

local function plain(v)
	return v ~= nil and not (issecretvalue and issecretvalue(v))
end

-- What can be shown, as the game's own meter lists it: { group, key, type, label, rate, first, deaths }.
--   rate: the amount a second stands beside the total; first: the amount a second comes first (DPS, HPS);
--   deaths: each line is a death, and a click on it opens the game's recap of it.
local function views()
	local T = Enum and Enum.DamageMeterType
	local out = {}
	if not T then
		return out
	end
	local function add(group, key, value, label, how)
		if value ~= nil then
			out[#out + 1] = { group = group, key = key, type = value, label = label, rate = how == "rate", first = how == "first", deaths = how == "deaths" }
		end
	end
	add(1, "damage", T.DamageDone, _G.DAMAGE_METER_TYPE_DAMAGE_DONE or "Damage Done", "rate")
	add(1, "dps", T.Dps, _G.DAMAGE_METER_TYPE_DPS or "DPS", "first")
	add(1, "taken", T.DamageTaken, _G.DAMAGE_METER_TYPE_DAMAGE_TAKEN or "Damage Taken", "rate")
	add(1, "avoidable", T.AvoidableDamageTaken, _G.DAMAGE_METER_TYPE_AVOIDABLE_DAMAGE_TAKEN or "Avoidable Damage Taken", "rate")
	add(1, "enemy", T.EnemyDamageTaken, _G.DAMAGE_METER_TYPE_ENEMY_DAMAGE_TAKEN or "Enemy Damage Taken", "rate")
	add(2, "healing", T.HealingDone, _G.DAMAGE_METER_TYPE_HEALING_DONE or "Healing Done", "rate")
	add(2, "hps", T.Hps, _G.DAMAGE_METER_TYPE_HPS or "HPS", "first")
	add(3, "interrupts", T.Interrupts, _G.DAMAGE_METER_TYPE_INTERRUPTS or "Interrupts")
	add(3, "dispels", T.Dispels, _G.DAMAGE_METER_TYPE_DISPELS or "Dispels")
	add(3, "deaths", T.Deaths, _G.DAMAGE_METER_TYPE_DEATHS or "Deaths", "deaths")
	return out
end

local function state()
	if not ns.char then
		return {}
	end
	if type(ns.char.meter) ~= "table" then
		ns.char.meter = {}
	end
	return ns.char.meter
end

local function view()
	local list = views()
	local want = state().view
	for _, v in ipairs(list) do
		if v.key == want then
			return v, list
		end
	end
	return list[1], list
end

--- Whether the game has meter data to give, and why not.
function M.Available()
	if not (DM and DM.GetCombatSessionFromType and Enum and Enum.DamageMeterType and Enum.DamageMeterSessionType) then
		return false, "This client keeps no damage meter."
	end
	if DM.IsDamageMeterAvailable then
		local ok, on, why = pcall(DM.IsDamageMeterAvailable)
		if ok and plain(on) and on == false then
			return false, (plain(why) and type(why) == "string" and why ~= "" and why) or "The game's damage meter is off."
		end
	end
	return true
end

-- The game's own names for this fight and for all of them.
local function fights(overall)
	if overall then
		return _G.DAMAGE_METER_OVERALL_SESSION or "Overall"
	end
	return _G.DAMAGE_METER_CURRENT_SESSION or "Current"
end

-- How long a fight lasted: 0:42, 12:05.
local function clock(seconds)
	seconds = math.floor(seconds + 0.5)
	return string.format("%d:%02d", math.floor(seconds / 60), seconds % 60)
end

-- The fights the game has kept since its meter was last reset, newest first: { id, name, label, seconds, named }. The
-- name is the game's (the enemy fought; named says so); a fight it gave no name is "Fight" and its number. The label
-- adds how long it lasted.
local function kept()
	local out = {}
	if not (DM and DM.GetAvailableCombatSessions and DM.GetCombatSessionFromID) then
		return out
	end
	local ok, list = pcall(DM.GetAvailableCombatSessions)
	if not ok or type(list) ~= "table" then
		return out
	end
	for _, s in ipairs(list) do
		local id = type(s) == "table" and s.sessionID
		if plain(id) and type(id) == "number" then
			local name = s.name
			local named = plain(name) and type(name) == "string" and name ~= ""
			if not named then
				local numbered = type(_G.DAMAGE_METER_COMBAT_NUMBER) == "string" and select(2, pcall(string.format, _G.DAMAGE_METER_COMBAT_NUMBER, id))
				name = type(numbered) == "string" and numbered ~= "" and numbered or ("Fight " .. id)
			end
			local seconds = s.durationSeconds
			local long = plain(seconds) and type(seconds) == "number" and seconds >= 1
			out[#out + 1] = { id = id, name = name, label = long and (name .. "  " .. clock(seconds)) or name, seconds = long and seconds or nil, named = named }
		end
	end
	table.sort(out, function(a, b)
		return a.id > b.id
	end)
	return out
end

-- Reading the game's meter ---------------------------------------------------------------------------------------------

-- A fight's lines for what is counted: by the game's kind of fight (all of them, the current one) or by its number.
-- Nil when the game refuses or has no such fight.
local function byType(sessionType, v)
	local ok, data = pcall(DM.GetCombatSessionFromType, sessionType, v.type)
	return ok and type(data) == "table" and data or nil
end
local function byID(id, v)
	if not DM.GetCombatSessionFromID then
		return nil
	end
	local ok, data = pcall(DM.GetCombatSessionFromID, id, v.type)
	return ok and type(data) == "table" and data or nil
end
local function has(session)
	return type(session) == "table" and type(session.combatSources) == "table" and #session.combatSources > 0
end
local function count(session)
	return type(session) == "table" and type(session.combatSources) == "table" and #session.combatSources or -1
end

-- Whether a fight is being fought: the game changed a number of it a moment ago. On a client that does not say when its
-- numbers change, whether you are in a fight.
local function fighting()
	if evented then
		return live.at ~= nil and GetTime() - live.at <= LIVE_FOR
	end
	if type(UnitAffectingCombat) ~= "function" then
		return false
	end
	local ok, on = pcall(UnitAffectingCombat, "player")
	return ok and plain(on) and on == true
end

-- A record of what the game's meter said and when, kept with the character's settings: the game's numbers for its
-- fights and how many lines its answers had, nothing else. It is what a wrong list is explained from afterwards.
local function log(what, more)
	local s = state()
	if type(s.log) ~= "table" then
		s.log = {}
	end
	local at = type(time) == "function" and time() or 0
	s.log[#s.log + 1] = at .. " " .. what .. (more and (" " .. more) or "")
	while #s.log > LOG_KEEP do
		table.remove(s.log, 1)
	end
end

-- What the game answers right now, for the record: lines under "current", under the live fight's number and under
-- "overall", the fights kept, and whether "current" is "overall" (told apart only out of a fight, when both are read).
local function probe()
	local S, T = Enum.DamageMeterSessionType, Enum.DamageMeterType
	local v = { type = T.DamageDone }
	local list = kept()
	local cur, all = byType(S.Current, v), byType(S.Overall, v)
	local listed = false
	for _, f in ipairs(list) do
		listed = listed or f.id == live.id
	end
	local own = live.id and listed and byID(live.id, v) or nil
	local same = "-"
	if has(cur) and has(all) then
		local a, b, c, d = cur.combatSources[1].totalAmount, all.combatSources[1].totalAmount, cur.totalAmount, all.totalAmount
		if plain(a) and plain(b) and plain(c) and plain(d) then
			same = (a == b and c == d and #cur.combatSources == #all.combatSources) and "1" or "0"
		end
	end
	local seconds = "-"
	if DM.GetSessionDurationSeconds then
		local ok, n = pcall(DM.GetSessionDurationSeconds, S.Current)
		if ok and plain(n) and type(n) == "number" then
			seconds = string.format("%.0f", n)
		end
	end
	return string.format("cur=%d id=%s listed=%s own=%d all=%d kept=%d newest=%s same=%s secs=%s", count(cur), tostring(live.id), listed and "1" or "0", count(own), count(all), #list, tostring(list[1] and list[1].id), same, seconds)
end

-- The lines to draw for what is counted, and where they are from ({ id } a fight by the game's number, { type } all the
-- fights or the game's current one; live: the fight being fought). A third value, true, says: nothing to read right
-- now, keep what is drawn (only when mayHold: what is drawn is the fight that was being fought). The game's "current"
-- fight is asked for only when said: the game has just changed a number of the fight being fought.
local function reading(v, list, mayHold, said)
	local S = Enum.DamageMeterSessionType
	if picked then
		return byID(picked, v), { id = picked }
	end
	if state().overall then
		return byType(S.Overall, v), { type = S.Overall }
	end
	local listed = false
	for _, f in ipairs(list) do
		listed = listed or f.id == live.id
	end
	if fighting() then
		-- The fight being fought: under its number once the game lists it, else as the game's current fight.
		if live.id and listed then
			local s = byID(live.id, v)
			if has(s) then
				return s, { id = live.id, live = true }
			end
		end
		if said or not evented then
			return byType(S.Current, v), { type = S.Current, live = true }
		end
		if mayHold then
			return nil, nil, true -- drawn a moment ago, and the game has said nothing since
		end
	end
	-- No fight is being fought: the last one, by its number. The game's "current" is not asked for here.
	if live.id and listed then
		return byID(live.id, v), { id = live.id, live = true }
	end
	if evented and mayHold and live.at and GetTime() - live.at <= HOLD_FOR then
		-- The fight is just over and the game has not filed it under its number yet: what was drawn of it stays.
		return nil, nil, true
	end
	if list[1] then
		return byID(list[1].id, v), { id = list[1].id }
	end
	if not (DM.GetAvailableCombatSessions and DM.GetCombatSessionFromID) then
		-- A client whose meter keeps no list of fights: its current fight is all there is to ask for.
		return byType(S.Current, v), { type = S.Current }
	end
	return nil
end

-- A fighter's abilities for what is counted, from where the lines are from: the game's breakdown, or nil. The fighter
-- is named to the game by what its line carried, handed back as it came (in a fight the add-on cannot read it).
local function abilities(where, v, fighter)
	local ok, data
	if where.id then
		if not DM.GetCombatSessionSourceFromID then
			return nil
		end
		ok, data = pcall(DM.GetCombatSessionSourceFromID, where.id, v.type, fighter.guid, fighter.creature)
	else
		if not DM.GetCombatSessionSourceFromType then
			return nil
		end
		ok, data = pcall(DM.GetCombatSessionSourceFromType, where.type, v.type, fighter.guid, fighter.creature)
	end
	return ok and type(data) == "table" and data or nil
end

-- How long the fight shown has lasted, in seconds, or nil: a kept fight's length; the fight being fought's time so far.
local function lasted(where, list)
	if not where then
		return nil
	end
	local S = Enum.DamageMeterSessionType
	if where.id then
		for _, f in ipairs(list) do
			if f.id == where.id and f.seconds then
				return f.seconds
			end
		end
		if not (where.id == live.id and fighting()) then
			return nil
		end
	elseif where.type ~= S.Current then
		return nil
	end
	if DM.GetSessionDurationSeconds then
		local ok, n = pcall(DM.GetSessionDurationSeconds, S.Current)
		if ok and plain(n) and type(n) == "number" and n >= 1 then
			return n
		end
	end
	return nil
end

-- Drawing --------------------------------------------------------------------------------------------------------------

-- Drawing a line. Its numbers may be ones an add-on cannot read: they go to the calls that take them, and a call
-- that fails leaves that part of the line empty.
local function both(fs, total, rate)
	fs:SetFormattedText("%s (%s)", AbbreviateLargeNumbers(total), AbbreviateLargeNumbers(rate))
end
local function one(fs, total)
	fs:SetText(AbbreviateLargeNumbers(total))
end
local function bothShare(fs, total, rate, share)
	fs:SetFormattedText("%s (%s)  %d%%", AbbreviateLargeNumbers(total), AbbreviateLargeNumbers(rate), share)
end
local function oneShare(fs, total, share)
	fs:SetFormattedText("%s  %d%%", AbbreviateLargeNumbers(total), share)
end
local function fill(bar, max, total)
	bar:SetMinMaxValues(0, max)
	bar:SetValue(total)
end
local function whole(bar)
	bar:SetMinMaxValues(0, 1)
	bar:SetValue(1)
end

-- The amount of a line: the total with the amount a second beside it, the amount a second first where that is what is
-- counted, or the total alone; with the share (a whole number of hundredths, or nil) after it.
local function amount(fs, v, total, rate, share)
	local a, b = total, rate
	if v.first then
		a, b = rate, total
	end
	if v.rate or v.first then
		if share and pcall(bothShare, fs, a, b, share) then
			return
		end
		if pcall(both, fs, a, b) then
			return
		end
	end
	if share and pcall(oneShare, fs, total, share) then
		return
	end
	if not pcall(one, fs, total) then
		fs:SetText("")
	end
end

local function tint(bar, class)
	local c = class and RAID_CLASS_COLORS and RAID_CLASS_COLORS[class]
	if c then
		bar:SetStatusBarColor(c.r * LIT, c.g * LIT, c.b * LIT, SEEN)
	else
		bar:SetStatusBarColor(0.34, 0.34, 0.34, SEEN)
	end
end

local function chatHost()
	local dock = GENERAL_CHAT_DOCK
	return (dock and dock.primary) or ChatFrame1
end

-- The chat window's font and the size picked for it (the game keeps both on the window): what the meter is written
-- in. The size is kept between a smallest and a largest that still make a list.
local function chatFont()
	local host = chatHost()
	local file, size
	if host and host.GetFont then
		local ok, f, h = pcall(host.GetFont, host)
		if ok and plain(f) and type(f) == "string" and f ~= "" and plain(h) and type(h) == "number" then
			file, size = f, h
		end
	end
	size = math.floor((size or 14) + 0.5)
	return file, math.max(SMALLEST, math.min(LARGEST, size))
end

-- White, in the chat's font, with a thin outline: read over any bar. Without the chat's font, the game's own outlined
-- numbers', which its own meter is written in.
local function write(fs, size)
	if not (fontFile and pcall(fs.SetFont, fs, fontFile, size or fontSize, "OUTLINE")) then
		local object = _G.NumberFontNormal or _G.GameFontHighlight
		if object then
			fs:SetFontObject(object)
		end
	end
	fs:SetTextColor(1, 1, 1)
	fs:SetShadowColor(0, 0, 0, 1)
	fs:SetShadowOffset(1, -1)
end

-- A line's three texts, in white (the number takes its colour as it is drawn).
local function dress(row)
	write(row.rank)
	write(row.name)
	write(row.value)
end

-- A line's place and pieces, set to the text's size: the number's column holds two figures and a dot; an ability's icon
-- is a little smaller than its line. Under a line that says whose abilities are listed, the lines stand one lower.
local function placeRow(row, slot)
	local y = -head - (slot - 1 + (up and 1 or 0)) * (rowHeight + GAP)
	row:ClearAllPoints()
	row:SetHeight(rowHeight)
	row:SetPoint("TOPLEFT", 2, y)
	row:SetPoint("TOPRIGHT", -2, y)
	row.rank:SetWidth(math.floor(fontSize * 1.5 + 0.5))
	row.icon:SetSize(rowHeight - 4, rowHeight - 4)
	row.lead = up and 1 or 0
end

-- A line as a fighter's (its number, then its name) or as an ability's (its icon, then its name).
local function shape(row, ability)
	if row.ability == ability then
		return
	end
	row.ability = ability
	row.name:ClearAllPoints()
	if ability then
		row.rank:Hide()
		row.icon:Show()
		row.name:SetPoint("LEFT", row.icon, "RIGHT", 5, 0)
	else
		row.icon:Hide()
		row.rank:Show()
		row.name:SetPoint("LEFT", row.rank, "RIGHT", 4, 0)
	end
	row.name:SetPoint("RIGHT", row.value, "LEFT", -8, 0)
end

local back

-- A press on a line. A fighter's: his abilities (a death: the game's own recap of it). An ability's: the right button
-- takes back to the fighters.
local function press(row, button)
	if up then
		if button == "RightButton" then
			K.Sound("IG_MAINMENU_OPTION_CHECKBOX_ON")
			back()
		end
		return
	end
	local s = row.source
	if type(s) ~= "table" then
		return
	end
	local recap = s.deathRecapID
	if plain(recap) and type(recap) == "number" and recap ~= 0 then
		if type(OpenDeathRecapUI) == "function" then
			pcall(OpenDeathRecapUI, recap)
		end
		return
	end
	local v = view()
	if not v or v.deaths or not (DM and (DM.GetCombatSessionSourceFromType or DM.GetCombatSessionSourceFromID)) then
		return
	end
	K.Sound("IG_MAINMENU_OPTION_CHECKBOX_ON")
	who = { guid = s.sourceGUID, creature = s.sourceCreatureID, name = s.name, class = plain(s.classFilename) and s.classFilename ~= "" and s.classFilename or nil, back = offset }
	offset = 0
	refresh()
end

-- The mouse over a line: the line is a little lighter (it takes a click), and an ability says what it is in the
-- game's own tooltip, where the game lets the add-on name the ability.
local function hover(row, on)
	row.over = on or nil
	row.light:SetShown(on and true or false)
	if not on then
		GameTooltip:Hide()
		return
	end
	local id = up and row.spell
	if plain(id) and type(id) == "number" and id > 0 and GameTooltip.SetSpellByID then
		GameTooltip:SetOwner(row, "ANCHOR_RIGHT")
		if pcall(GameTooltip.SetSpellByID, GameTooltip, id) then
			GameTooltip:Show()
		else
			GameTooltip:Hide()
		end
	end
end

-- A line: a bar over a darker track as wide as the line (the largest amount's bar fills it), a shade over both, and
-- on them the line's number or its icon, the name and the amount. It takes a press of either button.
local function newRow(slot)
	local row = CreateFrame("Button", nil, frame)
	row:RegisterForClicks("LeftButtonDown", "RightButtonDown")
	row:SetScript("OnClick", press)
	row:SetScript("OnEnter", function(self)
		hover(self, true)
	end)
	row:SetScript("OnLeave", function(self)
		hover(self, false)
	end)
	local bar = CreateFrame("StatusBar", nil, row)
	bar:SetAllPoints()
	bar:SetStatusBarTexture("Interface\\Buttons\\WHITE8X8")
	bar:SetMinMaxValues(0, 1)
	bar:SetValue(0)
	local track = bar:CreateTexture(nil, "BACKGROUND")
	track:SetAllPoints()
	track:SetColorTexture(0, 0, 0, 0.4)
	-- The bar's own fill a layer down, as the game keeps its own bars': what is drawn over it is over it for sure.
	local fillTexture = bar:GetStatusBarTexture()
	if fillTexture and fillTexture.SetDrawLayer then
		fillTexture:SetDrawLayer("BORDER")
	end
	-- The shade: black over the whole line, strongest at the bottom and gone at the top (the track under it is dark
	-- already, so it shows on the bar). It is unseen until the game takes the gradient: a client that cannot draw one
	-- keeps flat bars.
	local shade = bar:CreateTexture(nil, "ARTWORK")
	shade:SetAllPoints()
	shade:SetTexture(UI.WHITE)
	shade:SetVertexColor(0, 0, 0, 0)
	if CreateColor then
		shade:SetGradient("VERTICAL", CreateColor(0, 0, 0, SHADE), CreateColor(0, 0, 0, 0))
	end
	-- Under the mouse the whole line is a little lighter.
	local light = bar:CreateTexture(nil, "ARTWORK")
	light:SetAllPoints()
	light:SetColorTexture(1, 1, 1, 0.1)
	light:Hide()
	row.bar, row.shade, row.light = bar, shade, light
	row.rank = K.Text(bar, "NumberFontNormal", "RIGHT", "OVERLAY")
	row.rank:SetPoint("LEFT", 3, 0)
	-- An ability's icon, trimmed of the game's own border.
	row.icon = bar:CreateTexture(nil, "OVERLAY")
	row.icon:SetPoint("LEFT", 3, 0)
	row.icon:SetTexCoord(0.07, 0.93, 0.07, 0.93)
	row.icon:Hide()
	row.value = K.Text(bar, "NumberFontNormal", "RIGHT", "OVERLAY")
	row.value:SetPoint("RIGHT", -5, 0)
	row.name = K.Text(bar, "NumberFontNormal", "LEFT", "OVERLAY")
	row.name:SetPoint("LEFT", row.rank, "RIGHT", 4, 0)
	row.name:SetPoint("RIGHT", row.value, "LEFT", -8, 0)
	row.ability = false
	dress(row)
	placeRow(row, slot)
	rows[slot] = row
	return row
end

-- The text's size taken from the chat again (it may have been changed since): the top line, the lines and the note
-- follow.
local function measure()
	local file, size = chatFont()
	if file == fontFile and size == fontSize then
		return
	end
	fontFile, fontSize, rowHeight = file, size, size + PAD
	headSize = math.min(size, HEAD_LARGEST)
	head = headSize + 12
	if frame then
		for _, piece in ipairs(frame.pieces) do
			piece:SetHeight(head - 6)
			write(piece.label, headSize)
			piece:Tint()
			piece:Say(piece.label:GetText())
		end
		write(frame.clock, headSize)
		frame.clock:SetTextColor(QUIET[1], QUIET[2], QUIET[3])
		write(frame.note)
		frame.note:SetTextColor(0.85, 0.85, 0.85)
		frame.crumb:Dress()
	end
	for slot, row in ipairs(rows) do
		dress(row)
		placeRow(row, slot)
	end
end

local function note(text)
	frame.note:SetText(text or "")
	frame.note:SetShown(text ~= nil and text ~= "")
end

-- What "which fights" says: the kept fight's name, this fight or all of them. A kept fight the game no longer has
-- gives way to this fight.
local function showing(list)
	if picked then
		for _, fight in ipairs(list) do
			if fight.id == picked then
				return fight.name
			end
		end
		picked = nil
	end
	return fights(state().overall and true or false)
end

-- A text cut to its first bytes, never inside a letter of several bytes.
local function cut(text, bytes)
	while bytes > 0 do
		local after = text:byte(bytes + 1)
		if not after or after < 128 or after >= 192 then
			break
		end
		bytes = bytes - 1
	end
	return text:sub(1, bytes)
end

local function drawHead(where, list)
	local v = view()
	frame.what:Say(v and v.label or "")
	-- Reset, quiet until it is clicked once: then it asks, in a warmer colour.
	frame.reset.colour = armedAt and WARM or QUIET
	frame.reset:Say(armedAt and "Reset?" or "Reset")
	frame.reset:Tint()
	-- Report says for a moment that a report went out.
	if sentAt and GetTime() - sentAt > SAID_FOR then
		sentAt = nil
	end
	frame.report.colour = sentAt and GOLD or QUIET
	frame.report:Say(sentAt and "Sent" or "Report")
	frame.report:Tint()
	-- How long the fight shown has lasted.
	local seconds = lasted(where, list)
	frame.clock:SetText(seconds and clock(seconds) or "")
	local clockWidth = seconds and ((frame.clock:GetStringWidth() or 0) + 8) or 0
	-- Which fights: a kept fight's name is cut to the room left between the other pieces.
	local text = showing(list)
	frame.when:Say(text)
	local room = (frame:GetWidth() or 0) - (frame.what:GetWidth() or 0) - (frame.report:GetWidth() or 0) - (frame.reset:GetWidth() or 0) - clockWidth - 34
	local bytes = #text
	while bytes > 4 and (frame.when:GetWidth() or 0) > room do
		bytes = #cut(text, bytes - 1)
		frame.when:Say(cut(text, bytes) .. "...")
	end
	if seconds and (frame.when:GetWidth() or 0) > room then
		-- a chat window too narrow for all of it: the fight's length gives way to the words
		frame.clock:SetText("")
	end
end

-- How many lines fit under the top line (one fewer under the line that says whose abilities are listed).
local function fit()
	return math.max(1, math.floor(((frame:GetHeight() or 0) - head - 2) / (rowHeight + GAP)) - (up and 1 or 0))
end

local function hideRows(from)
	for slot = from or 1, #rows do
		rows[slot]:Hide()
	end
end

-- The row of a slot, made if need be, standing where the slot is now.
local function rowAt(slot)
	local row = rows[slot] or newRow(slot)
	if row.lead ~= (up and 1 or 0) then
		placeRow(row, slot)
	end
	return row
end

-- A fighter's line.
local function drawRow(row, s, index, max, v)
	shape(row, false)
	row.source, row.spell = s, nil
	local own = plain(s.isLocalPlayer) and s.isLocalPlayer == true
	local n = own and GOLD or QUIET
	row.rank:SetTextColor(n[1], n[2], n[3])
	if not pcall(row.name.SetText, row.name, s.name) then
		row.name:SetText("")
	end
	tint(row.bar, plain(s.classFilename) and s.classFilename or nil)
	if v.deaths then
		-- A death: who, and how far into the fight (where the game says and the add-on can read it).
		row.rank:SetText("")
		whole(row.bar)
		local at = s.deathTimeSeconds
		row.value:SetText(plain(at) and type(at) == "number" and at >= 0 and clock(at) or "")
		return
	end
	-- The line's number: gold on your own line, grey on the others.
	row.rank:SetText(index .. ".")
	if not pcall(fill, row.bar, max, s.totalAmount) then
		row.bar:SetMinMaxValues(0, 1)
		row.bar:SetValue(0)
	end
	amount(row.value, v, s.totalAmount, s.amountPerSecond)
end

-- An ability's name on its line: the ability, then the pet that used it or the one on the other end of it, quieter.
local function abilityFull(fs, sp)
	local detail = sp.combatSpellDetails
	fs:SetFormattedText("%s  |cffb8b8b8%s%s|r", C_Spell.GetSpellName(sp.spellID), sp.creatureName, detail.unitName)
end
local function abilityName(fs, sp)
	fs:SetText(C_Spell.GetSpellName(sp.spellID))
end
local function abilityIcon(icon, sp)
	icon:SetTexture(C_Spell.GetSpellTexture(sp.spellID))
end

-- An ability's line.
local function drawAbility(row, sp, src, v)
	shape(row, true)
	row.source, row.spell = nil, sp.spellID
	if not (C_Spell and C_Spell.GetSpellName and (pcall(abilityFull, row.name, sp) or pcall(abilityName, row.name, sp))) then
		row.name:SetText("?")
	end
	if not (C_Spell and C_Spell.GetSpellTexture and pcall(abilityIcon, row.icon, sp)) then
		row.icon:SetTexture(nil)
	end
	tint(row.bar, who.class)
	if not pcall(fill, row.bar, src.maxAmount, sp.totalAmount) then
		row.bar:SetMinMaxValues(0, 1)
		row.bar:SetValue(0)
	end
	-- Its share of the fighter's total: only where both can be read (out of a fight).
	local share
	local a, b = sp.totalAmount, src.totalAmount
	if plain(a) and plain(b) and type(a) == "number" and type(b) == "number" and b > 0 then
		share = math.floor(a / b * 100 + 0.5)
	end
	amount(row.value, v, sp.totalAmount, sp.amountPerSecond, share)
end

-- The fighter's abilities, under a line that says whose they are.
local function drawAbilities(v, where)
	local crumb = frame.crumb
	crumb:Place()
	crumb:Show()
	if not pcall(crumb.label.SetText, crumb.label, who.name) then
		crumb.label:SetText("")
	end
	local c = who.class and RAID_CLASS_COLORS and RAID_CLASS_COLORS[who.class]
	crumb.colour = c and { c.r, c.g, c.b } or WHITE
	crumb:Tint()
	local src = where and abilities(where, v, who) or nil
	local spells = src and type(src.combatSpells) == "table" and src.combatSpells or nil
	local n = spells and #spells or 0
	if not (src and pcall(one, crumb.value, src.totalAmount)) then
		crumb.value:SetText("")
	end
	if n == 0 then
		hideRows()
		note(where and "Nothing of that from this fighter in this fight." or "No fight yet.")
		return
	end
	note(nil)
	local room = fit()
	offset = math.max(0, math.min(offset, n - room))
	for slot = 1, room do
		local sp = spells[offset + slot]
		local row = rowAt(slot)
		if type(sp) == "table" then
			drawAbility(row, sp, src, v)
			row:Show()
		else
			row:Hide()
		end
	end
	hideRows(room + 1)
end

local function draw()
	if armedAt and GetTime() - armedAt > 3 then
		armedAt = nil
	end
	local ok, why = M.Available()
	local v = view()
	local said = fresh
	fresh = false
	-- The fights the game lists, read once for this drawing. A kept fight it no longer has gives way to this fight.
	local list = kept()
	if picked then
		local there = false
		for _, fight in ipairs(list) do
			there = there or fight.id == picked
		end
		if not there then
			picked = nil
		end
	end
	local was = up
	up = who ~= nil and ok and v ~= nil and not v.deaths
	-- What the lines would be: this kind of thing, of the fighters or of one fighter's abilities.
	local token = v and (v.key .. (up and "+" or "")) or nil
	local session, where, hold
	if ok and v then
		session, where, hold = reading(v, list, was == up and held ~= nil and held == token, said)
	end
	if hold then
		drawHead(heldFrom, list)
		return -- what is drawn stays: the game has not said or filed anything newer
	end
	drawHead(where, list)
	held = where and where.live and token or nil
	heldFrom = held and where or nil
	if up then
		drawAbilities(v, where)
		return
	end
	frame.crumb:Hide()
	local sources = session and type(session.combatSources) == "table" and session.combatSources or nil
	local n = sources and #sources or 0
	if n == 0 then
		hideRows()
		note(not ok and why or (where and where.id and "Nothing of that in this fight." or state().overall and "Nothing yet." or "No fight yet."))
		return
	end
	note(nil)
	local room = fit()
	offset = math.max(0, math.min(offset, n - room))
	-- Your own line stays in sight: when it is further down than the list shows, it takes the last place.
	local mine
	for i = 1, n do
		local me = sources[i].isLocalPlayer
		if plain(me) and me == true then
			mine = i
			break
		end
	end
	for slot = 1, room do
		local index = offset + slot
		if slot == room and mine and mine > index then
			index = mine
		end
		local s = sources[index]
		local row = rowAt(slot)
		if type(s) == "table" then
			drawRow(row, s, index, session.maxAmount, v)
			row:Show()
		else
			row:Hide()
		end
	end
	hideRows(room + 1)
end

-- Back from a fighter's abilities to the fighters, where the list stood.
back = function()
	if who then
		offset = who.back or 0
		who = nil
		if frame then
			GameTooltip:Hide()
		end
		refresh()
	end
end

-- Empties the game's meter: every fight it kept.
local function reset()
	armedAt = nil
	picked = nil
	who = nil
	live = {}
	if DM and DM.ResetAllCombatSessions then
		pcall(DM.ResetAllCombatSessions)
	end
end

-- Reads the game's numbers and draws them. Should the game refuse a reading, the meter says so and stays quiet: no
-- error at every drawing.
refresh = function()
	if not (frame and frame:IsShown()) then
		return
	end
	-- For the record: a fight seen to end, and what the game answers a while after it.
	local now = fighting()
	if wasFighting and not now and M.Available() then
		live.ended = GetTime()
		pcall(function()
			log("end", probe())
		end)
	elseif live.ended and not now and GetTime() - live.ended >= 15 then
		live.ended = nil
		pcall(function()
			log("after", probe())
		end)
	end
	wasFighting = now
	if not pcall(draw) then
		hideRows()
		note("The game is not giving its numbers right now.")
	end
end
M.Refresh = refresh

-- Reporting ------------------------------------------------------------------------------------------------------------

-- The list the meter shows, posted to a chat channel: a line that says what it is, then its first lines as the meter
-- writes them. The game sets the limits, and each is said rather than tried: its numbers cannot be read in a fight
-- (the calls that give them are SecretWhenInCombat), and during a boss fight, a battleground and the like no add-on
-- may post in chat (C_ChatInfo.InChatMessagingLockdown). Every line goes out at once, in the click or the typed
-- command that asked for it: out in the world the game takes a line of say from an add-on only then.
local LINES = { 5, 10, 25 } -- how many lines a report can have: the first unless another was picked
local IN_FIGHT = "Report after the fight: the game hides its numbers during one."
local HIDDEN = "The game is hiding these numbers right now. Report in a moment."
local FILING = "The game is still filing this fight. Report in a moment."
local NOTHING = "Nothing to report yet."

local function reportCount()
	local n = state().lines
	for _, want in ipairs(LINES) do
		if n == want then
			return n
		end
	end
	return LINES[1]
end

-- Something the player must be told now: where the game writes what cannot be done, in its gold; the chat's lines
-- are unseen while the meter is up.
local function tell(text)
	if type(UIErrorsFrame) == "table" and type(UIErrorsFrame.AddMessage) == "function" then
		UIErrorsFrame:AddMessage(text, GOLD[1], GOLD[2], GOLD[3])
	else
		ns.Print(text)
	end
end

-- Whether a call of the game's answers yes, plainly.
local function yes(fn, ...)
	if type(fn) ~= "function" then
		return false
	end
	local ok, on = pcall(fn, ...)
	return ok and plain(on) and on == true
end

-- Where a report can go right now, in the order of the game's own chat menu: { key, type (the game's word for the
-- channel), label, target }. Say always; the party or the raid, the instance's group and the guild when you are in
-- one; a whisper to the player you target, when it is one of your side.
local function channels()
	local out = {}
	local function add(key, chatType, word, english, target)
		local label = type(_G[word]) == "string" and _G[word] ~= "" and _G[word] or english
		out[#out + 1] = { key = key, type = chatType, label = target and (label .. ": " .. target) or label, target = target }
	end
	add("say", "SAY", "SAY", "Say")
	-- your own group is asked for by its kind: asked with no kind, the game answers for the instance's when you are in one
	if yes(IsInRaid, LE_PARTY_CATEGORY_HOME or 1) then
		add("raid", "RAID", "RAID", "Raid")
	elseif yes(IsInGroup, LE_PARTY_CATEGORY_HOME or 1) then
		add("party", "PARTY", "PARTY", "Party")
	end
	if yes(IsInGroup, LE_PARTY_CATEGORY_INSTANCE or 2) then
		add("instance", "INSTANCE_CHAT", "INSTANCE_CHAT", "Instance")
	end
	if yes(IsInGuild) then
		add("guild", "GUILD", "GUILD", "Guild")
	end
	if yes(UnitExists, "target") and yes(UnitIsPlayer, "target") and not yes(UnitIsUnit, "target", "player") and (type(UnitIsFriend) ~= "function" or yes(UnitIsFriend, "player", "target")) then
		local ok, name, realm = pcall(UnitName, "target")
		if ok and plain(name) and type(name) == "string" and name ~= "" then
			if plain(realm) and type(realm) == "string" and realm ~= "" then
				name = name .. "-" .. realm:gsub("[%s%-]", "") -- another realm's player is written to by name and realm, the realm without its spaces
			end
			add("target", "WHISPER", "WHISPER", "Whisper", name)
		end
	end
	return out
end

-- A number as the meter writes it.
local function figure(n)
	local ok, text = pcall(AbbreviateLargeNumbers, n)
	if ok and plain(text) and type(text) == "string" and text ~= "" then
		return text
	end
	return tostring(math.floor(n + 0.5))
end

-- A line's amount as the meter writes it for what is counted (see amount), with the share after it; nil when the
-- game hides one of its numbers.
local function figures(v, total, rate, share)
	if not (plain(total) and type(total) == "number") then
		return nil
	end
	local text
	if (v.rate or v.first) and rate ~= nil then
		if not (plain(rate) and type(rate) == "number") then
			return nil
		end
		text = v.first and (figure(rate) .. " (" .. figure(total) .. ")") or (figure(total) .. " (" .. figure(rate) .. ")")
	else
		text = figure(total)
	end
	return share and (text .. "  " .. share .. "%") or text
end

-- An ability as a report names it: its name, then the pet that used it or the one on the other end of it.
local function abilityText(sp)
	local name
	if C_Spell and C_Spell.GetSpellName then
		local ok, got = pcall(C_Spell.GetSpellName, sp.spellID)
		if ok and got ~= nil and not plain(got) then
			return nil
		end
		name = ok and got or nil
	end
	name = type(name) == "string" and name ~= "" and name or "?"
	local also = { sp.creatureName, type(sp.combatSpellDetails) == "table" and sp.combatSpellDetails.unitName or nil }
	for i = 1, 2 do
		local more = also[i]
		if more ~= nil and not plain(more) then
			return nil
		end
		if type(more) == "string" and more ~= "" then
			name = name .. " (" .. more .. ")"
		end
	end
	return name
end

-- What a report says, at most so many lines under the one that says what they are: the lines, or nil and why not.
local function reportText(most)
	local ok, why = M.Available()
	local v = view()
	if not (ok and v) then
		return nil, why or "The game keeps no damage meter here."
	end
	if yes(InCombatLockdown) then
		return nil, IN_FIGHT
	end
	local list = kept()
	local detail = who ~= nil and not v.deaths and M.Shown()
	local token = v.key .. (detail and "+" or "")
	local session, where, hold = reading(v, list, M.Shown() and held ~= nil and held == token, false)
	-- The fight just fought is not in the game's list yet: asked now, the game would give the fight before it.
	local unfiled = picked == nil and not state().overall and evented and live.at ~= nil and GetTime() - live.at <= HOLD_FOR and not (where and where.live)
	if hold or unfiled then
		return nil, FILING
	end
	-- The first line: what is counted, then which fights. A fight picked by its name, or all of them, as the top line
	-- says it; the game's "current" fight by the name the game filed it under, when it gave it one: that says more to
	-- those who read the report than the game's word for "current".
	local fight
	if picked == nil and not state().overall then
		for _, known in ipairs(list) do
			if where and known.id == where.id and known.named then
				fight = known.name
			end
		end
	else
		fight = showing(list)
	end
	local out = { fight and (v.label .. ", " .. fight) or v.label }
	local seconds = lasted(where, list)
	if seconds then
		out[1] = out[1] .. " (" .. clock(seconds) .. ")"
	end
	if detail then
		-- A fighter's abilities: whose they are comes first.
		local src = where and abilities(where, v, who) or nil
		local spells = src and type(src.combatSpells) == "table" and src.combatSpells or nil
		if not spells or #spells == 0 then
			return nil, NOTHING
		end
		out[1] = (plain(who.name) and type(who.name) == "string" and who.name ~= "" and who.name or "A fighter") .. ": " .. out[1]
		for i = 1, math.min(#spells, most) do
			local sp = spells[i]
			local share
			local a, b = sp.totalAmount, src.totalAmount
			if plain(a) and plain(b) and type(a) == "number" and type(b) == "number" and b > 0 then
				share = math.floor(a / b * 100 + 0.5)
			end
			local name, text = abilityText(sp), figures(v, sp.totalAmount, sp.amountPerSecond, share)
			if not (name and text) then
				return nil, HIDDEN
			end
			out[#out + 1] = i .. ". " .. name .. "  " .. text
		end
		return out
	end
	local sources = session and type(session.combatSources) == "table" and session.combatSources or nil
	if not sources or #sources == 0 then
		return nil, NOTHING
	end
	for i = 1, math.min(#sources, most) do
		local s = sources[i]
		local name = type(s) == "table" and s.name or nil
		if not (plain(name) and type(name) == "string") then
			return nil, HIDDEN
		end
		if v.deaths then
			-- A death: who, and how far into the fight.
			local at = s.deathTimeSeconds
			out[#out + 1] = plain(at) and type(at) == "number" and at >= 0 and (name .. "  " .. clock(at)) or name
		else
			local text = figures(v, s.totalAmount, s.amountPerSecond)
			if not text then
				return nil, HIDDEN
			end
			out[#out + 1] = i .. ". " .. name .. "  " .. text
		end
	end
	return out
end

-- Posts the list shown to a channel (one of channels()), at most so many lines of it. True when it went out; else
-- false and why not.
local function post(channel, most)
	local locked = C_ChatInfo and C_ChatInfo.InChatMessagingLockdown
	if yes(locked) then
		return false, "The game lets no add-on post in chat right now. Report after this fight or match."
	end
	local text, why = reportText(most or reportCount())
	if not text then
		return false, why
	end
	local send = C_ChatInfo and C_ChatInfo.SendChatMessage or SendChatMessage
	if type(send) ~= "function" then
		return false, "This client lets no add-on post in chat."
	end
	for _, line in ipairs(text) do
		-- a line of chat holds 255 bytes, and a bar in it would start a colour or a link
		if not pcall(send, cut((line:gsub("|", "")), 255), channel.type, nil, channel.target) then
			return false, "The game did not take the report."
		end
	end
	sentAt = GetTime()
	return true
end
-- The same, and whatever goes wrong in it is a report that did not go out: no error in the click.
local function report(channel, most)
	sentAt = nil
	local ran, ok, why = pcall(post, channel, most)
	if not ran then
		return false, "The game did not take the report."
	end
	return ok, why
end

-- The words a typed command names a channel by.
local NAMED = { s = "say", say = "say", p = "party", party = "party", r = "raid", ra = "raid", raid = "raid", i = "instance", instance = "instance", g = "guild", guild = "guild", t = "target", target = "target", w = "target", whisper = "target" }
local NOT_IN = { party = "You are not in a party.", raid = "You are not in a raid.", instance = "You are not in an instance's group.", guild = "You are not in a guild.", target = "Target a player of your side to whisper the report." }

--- Posts the list shown. where: say, party, raid, instance, guild or target (nil: your group's chat, or say when you
--- are in none); most: how many lines (nil: as picked in the menu). True when it went out; else false and why not.
function M.Report(where, most)
	local key = where ~= nil and NAMED[where] or nil
	if where ~= nil and not key then
		return false, "Report to say, party, raid, instance, guild or target: /grim report raid 10."
	end
	local open, found = channels(), nil
	for _, channel in ipairs(open) do
		if key and channel.key == key then
			found = channel
		elseif not key and channel.key ~= "guild" and channel.key ~= "target" and (not found or found.key == "say" or channel.key == "instance") then
			found = channel -- the instance's group before the raid or the party, and say when you are in none
		end
	end
	if not found then
		return false, NOT_IN[key] or NOTHING
	end
	local ok, why = report(found, most)
	if M.Shown() then
		refresh()
	end
	return ok, why
end

--- /grim report [where] [lines]: see M.Report. What stops a report is said where the game says such things.
function M.Command(rest)
	local where, most
	for word in tostring(rest or ""):lower():gmatch("%S+") do
		local n = tonumber(word)
		if n then
			most = math.max(1, math.min(LINES[#LINES], math.floor(n)))
		else
			where = word
		end
	end
	local ok, why = M.Report(where, most)
	if not ok then
		tell(why)
	end
end

-- Where a report goes and how long it is, for the top line's Report and for the tab's menu. after: run when a report
-- was asked for. A length picked leaves the menu open: the channel is picked next.
local function reportEntries(root, after)
	if root.CreateTitle then
		root:CreateTitle("Report to")
	end
	for _, channel in ipairs(channels()) do
		root:CreateButton(channel.label, function()
			local ok, why = report(channel)
			if not ok then
				tell(why)
			end
			after()
		end)
	end
	if root.CreateDivider then
		root:CreateDivider()
	end
	for _, n in ipairs(LINES) do
		root:CreateRadio(n .. " lines", function(want)
			return reportCount() == want
		end, function(want)
			state().lines = want
			return type(MenuResponse) == "table" and MenuResponse.Refresh or nil
		end, n)
	end
end

-- What the choices are, for the dropdown buttons and for the tab's menu. after: run when one is picked.
local function countedRadios(root, after)
	local _, list = view()
	local group
	for _, entry in ipairs(list) do
		-- The game's own meter keeps damage, healing and the rest apart: so does a rule here.
		if group and entry.group ~= group and root.CreateDivider then
			root:CreateDivider()
		end
		group = entry.group
		root:CreateRadio(entry.label, function(key)
			local v = view()
			return v ~= nil and v.key == key
		end, function(key)
			state().view = key
			offset = 0
			if who then
				who.back = 0
			end
			after()
		end, entry.key)
	end
end
-- The list of kept fights in the menu: so many of the newest in the list itself, the rest in pieces of so many, and no
-- more pieces than so many.
local NEWEST, PIECE, PIECES = 10, 20, 10
-- Which fights: false this fight, true all of them, a number the kept fight of that number.
local function isShown(want)
	if type(want) == "number" then
		return picked == want
	end
	return picked == nil and (state().overall and true or false) == want
end
local function show(want)
	if type(want) == "number" then
		picked = want
	else
		picked = nil
		state().overall = want or nil
	end
	offset = 0
	if who then
		who.back = 0
	end
end
-- newest: how many of the kept fights stand in the list itself (the rest go under "Earlier fights").
local function fightRadios(root, after, newest)
	local function set(want)
		show(want)
		after()
	end
	root:CreateRadio(fights(false), isShown, set, false)
	root:CreateRadio(fights(true), isShown, set, true)
	-- then every fight the game has kept since the last reset, newest first: the newest in the list itself, the older
	-- ones under "Earlier fights", so the menu stays short (the game keeps up to thirty). The game's menu has a
	-- scrolling mode for long lists; it draws an add-on's lines one on top of the other, so it is not used.
	local list = kept()
	if #list == 0 then
		return
	end
	if root.CreateDivider then
		root:CreateDivider()
	end
	-- one or two more than that stay in the list: no piece for so few
	local direct = #list <= newest + 2 and #list or newest
	for i = 1, direct do
		root:CreateRadio(list[i].label, isShown, set, list[i].id)
	end
	local rest = #list - direct
	local at, pieces = direct + 1, 0
	while at <= #list and pieces < PIECES do
		local last = math.min(#list, at + PIECE - 1)
		local sub = root:CreateButton(rest <= PIECE and "Earlier fights" or ("Earlier fights, " .. at .. " to " .. last))
		for i = at, last do
			sub:CreateRadio(list[i].label, isShown, set, list[i].id)
		end
		at, pieces = last + 1, pieces + 1
	end
	if at <= #list and root.CreateTitle then
		root:CreateTitle((#list - at + 1) .. " older fights are not listed")
	end
end

-- A piece of the top line: its text written like the lines', in its colour, white under the mouse; no art.
--   fill(root): the piece is one of the game's dropdown buttons, bare of the game's art: a small chevron after its
--     text, and a press opens the game's own menu, filled by fill, under it. nil when this client has no such button.
--   onClick(button): a plain button instead.
--   bare: no chevron after the text (Report: a word, as Reset is).
local function piece(parent, colour, tipTitle, tipBody, onClick, fillMenu, bare)
	local b
	if fillMenu then
		local ok, d = pcall(CreateFrame, "DropdownButton", nil, parent)
		if not (ok and type(d) == "table" and type(d.SetupMenu) == "function") then
			return nil
		end
		if not pcall(d.SetupMenu, d, function(_, root)
			fillMenu(root)
		end) then
			d:Hide()
			return nil
		end
		b = d
		if not bare then
			b.chevron = UI.Mark(b, "Chevron", 10, colour, "OVERLAY")
		end
	else
		b = CreateFrame("Button", nil, parent)
		b:RegisterForClicks("LeftButtonUp", "RightButtonUp")
		b:SetScript("OnClick", function(_, button)
			K.Sound("IG_MAINMENU_OPTION_CHECKBOX_ON")
			onClick(button)
			refresh()
		end)
	end
	b.colour = colour
	b.label = K.Text(b, "NumberFontNormal", "LEFT", "OVERLAY")
	b.label:SetPoint("LEFT", 4, 0)
	if b.chevron then
		-- The mark's own art keeps a margin round the chevron: it stands a few units after the text.
		b.chevron:SetPoint("LEFT", b.label, "RIGHT", 3, -1)
	end
	--- Writes the piece's text, and makes the piece as wide as it.
	function b:Say(text)
		self.label:SetText(text or "")
		self:SetWidth((self.label:GetStringWidth() or 30) + (self.chevron and 21 or 8))
	end
	--- Its colour: white under the mouse.
	function b:Tint()
		local c = self.over and WHITE or self.colour
		self.label:SetTextColor(c[1], c[2], c[3])
		if self.chevron then
			self.chevron:SetVertexColor(c[1], c[2], c[3])
		end
	end
	b:SetScript("OnEnter", function(self)
		self.over = true
		self:Tint()
		if tipTitle then
			GameTooltip:SetOwner(self, "ANCHOR_TOPLEFT")
			GameTooltip:SetText(tipTitle, 1, 1, 1)
			GameTooltip:AddLine(tipBody, 1, 0.82, 0, true)
			GameTooltip:Show()
		end
	end)
	b:SetScript("OnLeave", function(self)
		self.over = nil
		self:Tint()
		GameTooltip:Hide()
	end)
	b:SetHeight(head - 6)
	write(b.label, headSize)
	b:Tint()
	return b
end

-- The line over a fighter's abilities: a chevron that points back, the fighter's name in the class's colour and the
-- fighter's total at the right end. A click on it takes back to the fighters.
local function buildCrumb()
	local c = CreateFrame("Button", nil, frame)
	c:RegisterForClicks("LeftButtonUp", "RightButtonUp")
	c:SetScript("OnClick", function()
		K.Sound("IG_MAINMENU_OPTION_CHECKBOX_ON")
		back()
	end)
	local under = c:CreateTexture(nil, "BACKGROUND")
	under:SetAllPoints()
	under:SetColorTexture(0, 0, 0, 0.4)
	c.mark = UI.Mark(c, "Chevron", 10, QUIET, "OVERLAY")
	c.mark:SetPoint("LEFT", 5, 0)
	if c.mark.SetRotation then
		c.mark:SetRotation(-math.pi / 2) -- the dropdowns' chevron points down: turned, it points back
	end
	c.value = K.Text(c, "NumberFontNormal", "RIGHT", "OVERLAY")
	c.value:SetPoint("RIGHT", -5, 0)
	c.label = K.Text(c, "NumberFontNormal", "LEFT", "OVERLAY")
	c.label:SetPoint("LEFT", c.mark, "RIGHT", 5, 0)
	c.label:SetPoint("RIGHT", c.value, "LEFT", -8, 0)
	c.colour = WHITE
	function c:Dress()
		write(self.label)
		write(self.value)
		self:Tint()
	end
	function c:Tint()
		local colour = self.colour
		self.label:SetTextColor(colour[1], colour[2], colour[3])
		local m = self.over and WHITE or QUIET
		self.mark:SetVertexColor(m[1], m[2], m[3])
	end
	function c:Place()
		self:ClearAllPoints()
		self:SetHeight(rowHeight)
		self:SetPoint("TOPLEFT", 2, -head)
		self:SetPoint("TOPRIGHT", -2, -head)
	end
	c:SetScript("OnEnter", function(self)
		self.over = true
		self:Tint()
		GameTooltip:SetOwner(self, "ANCHOR_TOPLEFT")
		GameTooltip:SetText("Back to the fighters", 1, 1, 1)
		GameTooltip:Show()
	end)
	c:SetScript("OnLeave", function(self)
		self.over = nil
		self:Tint()
		GameTooltip:Hide()
	end)
	c:Dress()
	c:Place()
	c:Hide()
	return c
end

local function build()
	local host = chatHost()
	frame = CreateFrame("Frame", "GrimoireForeverMeter", UIParent)
	frame:SetAllPoints(host)
	-- In the chat tabs' layer, under them, over the chat windows whatever level they were raised to; every click on
	-- its place is its own, and the wheel moves its list.
	frame:SetFrameStrata("MEDIUM")
	frame:SetFrameLevel(1)
	frame:EnableMouse(true)
	frame:EnableMouseWheel(true)
	local under = frame:CreateTexture(nil, "BACKGROUND")
	under:SetAllPoints()
	under:SetColorTexture(0, 0, 0, 0.5)
	-- What is counted and which fights: the game's dropdown buttons where the client has them, else words that a
	-- click moves to the next choice.
	local what = piece(frame, GOLD, nil, nil, nil, function(root)
		countedRadios(root, refresh)
	end)
	local when = what and piece(frame, GOLD, nil, nil, nil, function(root)
		fightRadios(root, refresh, NEWEST)
	end)
	if what and when then
		frame.dropdowns = true
	else
		if what then
			what:Hide()
		end
		what = piece(frame, GOLD, "What is counted", "Click for the next, as the game's own meter lists them: damage, healing, then interrupts, dispels and deaths. Right-click for the one before.", function(button)
			local v, list = view()
			for i, entry in ipairs(list) do
				if entry == v then
					local step = button == "RightButton" and -1 or 1
					state().view = list[(i - 1 + step) % #list + 1].key
				end
			end
			offset = 0
			if who then
				who.back = 0
			end
		end)
		when = piece(frame, GOLD, "Which fights", "Click for the next: this fight, all of them, then each fight the game has kept since the last reset, newest first. Right-click for the one before.", function(button)
			local order = { false, true }
			for _, fight in ipairs(kept()) do
				order[#order + 1] = fight.id
			end
			local at = 1
			for i, want in ipairs(order) do
				if isShown(want) then
					at = i
				end
			end
			show(order[(at - 1 + (button == "RightButton" and -1 or 1)) % #order + 1])
		end)
	end
	what:SetPoint("TOPLEFT", 3, -3)
	when:SetPoint("LEFT", what, "RIGHT", 10, 0)
	-- How long the fight shown has lasted, quieter, after which fights.
	local time = K.Text(frame, "NumberFontNormal", "LEFT", "OVERLAY")
	time:SetPoint("LEFT", when, "RIGHT", 4, 0)
	write(time, headSize)
	time:SetTextColor(QUIET[1], QUIET[2], QUIET[3])
	frame.clock = time
	-- Reset takes two clicks, three seconds apart at most.
	local again = piece(frame, QUIET, "Reset", "Empties the game's damage meter: every fight it kept. Click twice.", function()
		if armedAt and GetTime() - armedAt <= 3 then
			reset()
		else
			armedAt = GetTime()
		end
	end)
	again:SetPoint("TOPRIGHT", -3, -3)
	-- Report, before Reset, a quiet word as Reset is: a press opens the game's menu of where it can go, under the
	-- word; on a client without such a button a click posts to your group's chat, or to say when you are in none.
	local word = piece(frame, QUIET, "Report", "Posts this list to chat: pick where, and how many lines.", nil, function(root)
		reportEntries(root, refresh)
	end, true)
	word = word or piece(frame, QUIET, "Report", "Posts this list to your group's chat, or to say when you are in no group. /grim report guild 10 picks where and how many lines.", function()
		local ok, why = M.Report()
		if not ok then
			tell(why)
		end
	end)
	word:SetPoint("RIGHT", again, "LEFT", -4, 0)
	frame.what, frame.when, frame.report, frame.reset = what, when, word, again
	frame.pieces = { what, when, word, again }
	frame.note = K.Text(frame, "NumberFontNormal", "CENTER")
	frame.note:SetPoint("LEFT", 12, -8)
	frame.note:SetPoint("RIGHT", -12, -8)
	frame.note:SetWordWrap(true)
	write(frame.note)
	frame.note:SetTextColor(0.85, 0.85, 0.85)
	frame.crumb = buildCrumb()
	frame:SetScript("OnMouseWheel", function(_, delta)
		offset = math.max(0, offset - delta)
		refresh()
	end)
	-- A right-click on the meter's own ground, between or under the lines, takes back to the fighters too.
	frame:SetScript("OnMouseUp", function(_, button)
		if button == "RightButton" and up then
			back()
		end
	end)
	local since = 0
	frame:SetScript("OnUpdate", function(_, elapsed)
		since = since + elapsed
		if (dirty and since >= SOON) or since >= TICK then
			since = 0
			dirty = false
			refresh()
		end
	end)
	frame:SetScript("OnShow", refresh)
	frame:Hide()
end

-- The chat's own lines, unseen while the meter is up and back after: their look only, nothing of the chat is changed.
local function lines(chatFrame, seen)
	local holder = chatFrame and chatFrame.FontStringContainer
	if holder and holder.SetAlpha then
		pcall(holder.SetAlpha, holder, seen and 1 or 0)
	end
end

local function selectedChat()
	local dock = GENERAL_CHAT_DOCK
	return (dock and dock.selected) or ChatFrame1
end

local function chatTabOf(chatFrame)
	local name = chatFrame and chatFrame.GetName and chatFrame:GetName()
	return name and _G[name .. "Tab"] or nil
end

-- The picked look of a chat tab: its three lit pieces.
local function lit(chatTab, on)
	if not chatTab then
		return
	end
	for _, key in ipairs({ "ActiveLeft", "ActiveMiddle", "ActiveRight" }) do
		local art = chatTab[key]
		if art and art.SetShown then
			art:SetShown(on)
		end
	end
end

--- Whether the meter is the tab that is up.
function M.Shown()
	return frame ~= nil and frame:IsShown()
end

--- Puts the chat back: the meter away, the chat's lines and its picked tab as they were.
function M.Close()
	if dimmed then
		lines(dimmed, true)
		if dimmed == selectedChat() then
			lit(chatTabOf(dimmed), true)
		end
		dimmed = nil
	end
	if frame then
		frame:Hide()
	end
	if tab then
		lit(tab, false)
	end
end

--- Shows the meter where the chat's lines are: the fighters.
function M.Open()
	if not tab then
		return
	end
	if not frame then
		build()
	end
	measure()
	M.Close()
	dimmed = selectedChat()
	lines(dimmed, false)
	lit(chatTabOf(dimmed), false)
	lit(tab, true)
	offset = 0
	who = nil
	frame:Show()
end

-- The tab's place: after the chat window's last tab, in its layer.
local function place()
	if not tab then
		return
	end
	local dock = GENERAL_CHAT_DOCK
	local list = dock and type(dock.DOCKED_CHAT_FRAMES) == "table" and dock.DOCKED_CHAT_FRAMES
	local last = chatTabOf(list and list[#list] or ChatFrame1)
	if not last then
		tab:Hide()
		return
	end
	if tab.after ~= last then
		tab.after = last
		tab:ClearAllPoints()
		tab:SetPoint("BOTTOMLEFT", last, "BOTTOMRIGHT", 1, 0)
		tab:SetFrameStrata(last:GetFrameStrata() or "MEDIUM")
		tab:SetFrameLevel(last:GetFrameLevel() or 1)
	end
	tab:Show()
end

-- The top line's choices in the game's own menu, on a right-click of the tab (a chat tab has its menu there too).
-- A choice made there shows the meter. False when this client has no such menu.
local function menu(owner)
	if not (type(MenuUtil) == "table" and MenuUtil.CreateContextMenu) then
		return false
	end
	local function shown()
		offset = 0
		if M.Shown() then
			refresh()
		else
			M.Open()
		end
	end
	return (pcall(MenuUtil.CreateContextMenu, owner, function(_, root)
		root:CreateTitle("Damage meter")
		countedRadios(root, shown)
		root:CreateDivider()
		-- the tab's menu holds what is counted too: its kept fights all go under "Earlier fights"
		fightRadios(root, shown, 0)
		root:CreateDivider()
		-- Report, as in the top line: the meter need not be up for it.
		reportEntries(root:CreateButton("Report"), function()
			if M.Shown() then
				refresh()
			end
		end)
		-- Two steps, as Reset in the top line takes two clicks.
		local sub = root:CreateButton("Reset")
		sub:CreateButton("Empty the game's meter", function()
			reset()
			refresh()
		end)
	end))
end

local function makeTab()
	local ok, b = pcall(CreateFrame, "Button", "GrimoireForeverMeterTab", UIParent, "ChatTabArtTemplate")
	if not (ok and b) then
		b = CreateFrame("Button", "GrimoireForeverMeterTab", UIParent)
		b:SetSize(64, 32)
		local bg = b:CreateTexture(nil, "BACKGROUND")
		bg:SetPoint("TOPLEFT", 0, -6)
		bg:SetPoint("BOTTOMRIGHT", 0, 0)
		bg:SetColorTexture(0, 0, 0, 0.5)
	end
	local text = K.Text(b, "GameFontNormalSmall", "CENTER")
	text:SetPoint("CENTER", 0, -5)
	text:SetText("Damage")
	b.Text = text
	b:SetWidth(math.max(54, (text:GetStringWidth() or 40) + 30))
	b:RegisterForClicks("LeftButtonUp", "RightButtonUp")
	b:SetScript("OnClick", function(self, button)
		K.Sound("U_CHAT_SCROLL_BUTTON")
		if button == "RightButton" and menu(self) then
			return
		end
		if not M.Shown() then
			M.Open()
		end
	end)
	b:SetScript("OnEnter", function(self)
		GameTooltip:SetOwner(self, "ANCHOR_TOPLEFT")
		GameTooltip:SetText("Damage meter", 1, 1, 1)
		GameTooltip:AddLine("Grimoire's, from the game's own numbers. Any chat tab brings the chat back.", 1, 0.82, 0, true)
		GameTooltip:AddLine("Click a line: that fighter's abilities.", 0.4, 0.9, 0.4, true)
		GameTooltip:AddLine("Right-click: what is counted, which fights, report, reset.", 0.4, 0.9, 0.4, true)
		GameTooltip:Show()
	end)
	b:SetScript("OnLeave", function()
		GameTooltip:Hide()
	end)
	tab = b
	lit(tab, false)
	-- The tab fades in and out with the chat's own: its strength is read off the chat's picked tab.
	local since = 0
	b:SetScript("OnUpdate", function(self, elapsed)
		since = since + elapsed
		if since < 0.1 then
			return
		end
		since = 0
		local chatTab = chatTabOf(selectedChat())
		local a = chatTab and chatTab:GetAlpha()
		a = plain(a) and type(a) == "number" and a or 1
		self:SetAlpha(M.Shown() and a or math.max(0.2, a * 0.55))
	end)
end

local hooked = false
local function hook()
	if hooked then
		return
	end
	hooked = true
	-- A click on a chat tab (not the right-click that opens its menu) brings the chat back.
	if type(FCF_Tab_OnClick) == "function" then
		hooksecurefunc("FCF_Tab_OnClick", function(_, button)
			if button ~= "RightButton" and M.Shown() then
				M.Close()
			end
		end)
	end
	-- The chat window lays its tabs out again: ours follows the last, and the picked look stays ours while we are up.
	if type(FCFDock_UpdateTabs) == "function" then
		hooksecurefunc("FCFDock_UpdateTabs", function()
			if not tab or not tab:IsShown() then
				return
			end
			place()
			if M.Shown() then
				if dimmed ~= selectedChat() then
					M.Close() -- another chat window was picked some other way
				else
					lit(chatTabOf(dimmed), false)
				end
			end
		end)
	end
end

--- Shows the tab, or takes it away, as Options say.
function M.Update()
	-- Wherever the game has the meter's calls, the tab is there: when the game's meter is off, the meter says so.
	local has = DM and DM.GetCombatSessionFromType and Enum and Enum.DamageMeterType and Enum.DamageMeterSessionType
	local on = ns.db and ns.db.meterTab ~= false and has and chatTabOf(ChatFrame1) ~= nil
	if not on then
		M.Close()
		if tab then
			tab:Hide()
		end
		return
	end
	if not tab then
		makeTab()
		hook()
	end
	place()
end
ns.UpdateMeterTab = M.Update

ns.On("PLAYER_ENTERING_WORLD", function()
	-- The chat window is laid out as the character enters the world: the tab joins it just after (and once more a
	-- little later, should the chat have been slow).
	C_Timer.After(1, M.Update)
	C_Timer.After(5, M.Update)
end)

-- What the game says about its meter, heard whether the meter is up or not: which fight it is filling is known when
-- the meter is opened. A client without one of these events keeps the slow drawings.
-- The numbers of a fight changed (twice each time: once with no fight's number, for all the fights, and once with the
-- number of the fight being fought).
local heard = pcall(ns.On, "DAMAGE_METER_COMBAT_SESSION_UPDATED", function(_, id)
	if plain(id) and type(id) == "number" and id ~= 0 and live.id ~= id then
		live.id = id
		pcall(log, "fight", tostring(id))
	end
	live.at = GetTime()
	live.ended = nil
	dirty, fresh = true, true
end)
-- A new fight is the game's current one: its number comes with its first numbers.
heard = pcall(ns.On, "DAMAGE_METER_CURRENT_SESSION_UPDATED", function()
	pcall(log, "current", "was=" .. tostring(live.id))
	live.id = nil
	live.at = GetTime()
	live.ended = nil
	dirty, fresh = true, true
end) and heard
evented = heard and true or false
-- The game's meter was emptied (here or in the game's own window): the fights it kept are gone.
pcall(ns.On, "DAMAGE_METER_RESET", function()
	picked = nil
	who = nil
	live = {}
	pcall(log, "reset")
	if M.Shown() then
		refresh()
	end
end)
