-- GearScore: one number for the gear a player wears, with the average item level, as one line in tooltips
-- (Tooltip.lua). The arithmetic is the GearScore add-ons' own (GearScore, GearScoreLite and TacoTip publish it), so the
-- number matches what players quote; the code is Grimoire's.
--
-- Your own gear is read as it is. Another player's is read by inspecting them, the way the game's Inspect does it: once,
-- when you point at them out of combat and in range, never while the game's own Inspect window is open, and kept for
-- ten minutes. In a fight nothing is asked and the last score read is shown. With another GearScore add-on loaded,
-- Grimoire leaves player tooltips to it.
local _, ns = ...

local G = {}
ns.GearScore = G

local SCALE = 1.8618
local KEEP = 600 -- seconds a player's score is kept
local PAUSE = 1.5 -- seconds between two inspections
local ANSWER = 4 -- seconds to wait for an inspection's answer

local function plain(v)
	return v ~= nil and not (issecretvalue and issecretvalue(v))
end

-- What each kind of slot weighs.
local SLOT = {
	INVTYPE_RELIC = 0.3164,
	INVTYPE_TRINKET = 0.5625,
	INVTYPE_2HWEAPON = 2,
	INVTYPE_WEAPONMAINHAND = 1,
	INVTYPE_WEAPONOFFHAND = 1,
	INVTYPE_RANGED = 0.3164,
	INVTYPE_THROWN = 0.3164,
	INVTYPE_RANGEDRIGHT = 0.3164,
	INVTYPE_SHIELD = 1,
	INVTYPE_WEAPON = 1,
	INVTYPE_HOLDABLE = 1,
	INVTYPE_HEAD = 1,
	INVTYPE_NECK = 0.5625,
	INVTYPE_SHOULDER = 0.75,
	INVTYPE_CHEST = 1,
	INVTYPE_ROBE = 1,
	INVTYPE_WAIST = 0.75,
	INVTYPE_LEGS = 1,
	INVTYPE_FEET = 0.75,
	INVTYPE_WRIST = 0.5625,
	INVTYPE_HAND = 0.75,
	INVTYPE_FINGER = 0.5625,
	INVTYPE_CLOAK = 0.5625,
	INVTYPE_BODY = 0,
}

-- (item level - a) / b, by quality (2 uncommon, 3 rare, 4 epic): HIGH for the item levels of later expansions, LOW for
-- Classic's, EARLY for epics under item level 100.
local HIGH = { [4] = { 91.45, 0.65 }, [3] = { 81.375, 0.8125 }, [2] = { 73, 1 } }
local LOW = { [4] = { 26, 1.2 }, [3] = { 0.75, 1.8 }, [2] = { 8, 2 }, [1] = { 0, 2.25 } }
local EARLY = { [4] = { 0.25, 1.6275 } }

local function terms(level, quality)
	if quality == 4 and level < 100 then
		return EARLY[4]
	elseif (quality == 4 and level < 168) or (quality == 3 and level < 148) or (quality == 2 and level < 138) or level <= 120 then
		return LOW[quality]
	end
	return HIGH[quality] or LOW[quality]
end

--- The score of one item from its level, quality and kind of slot (INVTYPE_...), or nil for something not worn.
function G.Score(level, quality, slot)
	local weight = slot and SLOT[slot]
	if not (weight and type(level) == "number" and type(quality) == "number") then
		return nil
	end
	local scale = 1
	if quality == 5 or quality == 6 then
		scale, quality = 1.3, 4
	elseif quality == 7 then
		quality = 3
	elseif quality <= 1 then
		scale, quality = 0.005, 2
	end
	local t = terms(level, quality)
	if not t then
		return nil
	end
	return math.max(0, math.floor((level - t[1]) / t[2] * SCALE * weight * scale))
end

local getInfo = (C_Item and C_Item.GetItemInfo) or GetItemInfo
local getLevel = C_Item and C_Item.GetDetailedItemLevelInfo or GetDetailedItemLevelInfo

--- An item's score, item level, quality and kind of slot, from its link or id; nil while the game has not loaded it, or
--- for something not worn.
function G.Item(item)
	if not (item and getInfo) then
		return nil
	end
	local ok, name, _, quality, level, _, _, _, _, slot = pcall(getInfo, item)
	if not ok or not plain(name) or not plain(quality) or not plain(slot) or slot == "" then
		return nil
	end
	-- The level this very item has, where the game tells it apart from the item's base level.
	if getLevel then
		local okLevel, real = pcall(getLevel, item)
		if okLevel and plain(real) and type(real) == "number" and real > 0 then
			level = real
		end
	end
	if not plain(level) or type(level) ~= "number" then
		return nil
	end
	local score = G.Score(level, quality, slot)
	if not score then
		return nil
	end
	return score, level, quality, slot
end

--- The gear a unit wears, added up: score, average item level, the middle quality of its pieces, and whether every
--- piece was read (false while the game still loads some). Nil when nothing could be read.
function G.Unit(unit)
	if not (GetInventoryItemLink and unit) then
		return nil
	end
	local links, missing = {}, false
	for slot = 1, 18 do
		if slot ~= 4 then
			local ok, link = pcall(GetInventoryItemLink, unit, slot)
			if ok and plain(link) and link then
				links[slot] = link
			elseif GetInventoryItemID then
				-- Worn, but its link has not arrived yet.
				local okID, id = pcall(GetInventoryItemID, unit, slot)
				if okID and plain(id) and id then
					missing = true
				end
			end
		end
	end
	local hunter = false
	if UnitClass then
		local ok, _, class = pcall(UnitClass, unit)
		hunter = ok and plain(class) and class == "HUNTER"
	end
	-- A two-hander with something in the other hand: each counts half.
	local halves = 1
	local _, _, _, mainSlot = G.Item(links[16])
	local _, _, _, offSlot = G.Item(links[17])
	if links[16] and links[17] and (mainSlot == "INVTYPE_2HWEAPON" or offSlot == "INVTYPE_2HWEAPON") then
		halves = 0.5
	end
	local total, levels, count, qualities = 0, 0, 0, {}
	for slot = 1, 18 do
		local link = links[slot]
		if link then
			local score, level, quality = G.Item(link)
			if score then
				-- A hunter's bow is the weapon that counts; the melee weapons are worth a ranged slot each.
				if hunter and (slot == 16 or slot == 17) then
					score = score * 0.3164
				elseif hunter and slot == 18 then
					score = score * 5.3224
				end
				if slot == 16 or slot == 17 then
					score = score * halves
				end
				total, levels, count = total + score, levels + level, count + 1
				qualities[#qualities + 1] = quality
			else
				missing = true
			end
		end
	end
	if count == 0 then
		return nil
	end
	table.sort(qualities)
	return math.floor(total), math.floor(levels / count), qualities[math.ceil(#qualities / 2)], not missing
end

-- Players -----------------------------------------------------------------------------------------------------------

local seen = {} -- guid -> { score, level, quality, at }
local pending -- the inspection asked for: { guid, at }
local last = 0 -- GetTime() of the last inspection asked for

local function busy()
	if InCombatLockdown then
		local ok, v = pcall(InCombatLockdown)
		if ok and plain(v) and v == true then
			return true
		end
	end
	return false
end

local other -- asked once the game is in: add-ons load before the first tooltip

--- Whether another add-on writes GearScore into player tooltips already.
function G.Other()
	if other ~= nil then
		return other
	end
	local loaded = (C_AddOns and C_AddOns.IsAddOnLoaded) or IsAddOnLoaded
	local found = false
	if type(loaded) == "function" then
		for _, name in ipairs({ "Gearscore_Forever", "GearScore", "GearScoreLite", "GearScoreClassic", "TacoTip" }) do
			local ok, on = pcall(loaded, name)
			if ok and on then
				found = true
				break
			end
		end
	end
	if ns.char then
		other = found -- settled only after the login: every add-on is loaded by then
	end
	return found
end

local function keep(guid, score, level, quality)
	seen[guid] = { score = score, level = level, quality = quality, at = GetTime() }
end

--- A player's score as last read: score, average item level, the middle quality of the pieces; nil when not known.
function G.Known(guid)
	local s = guid and seen[guid]
	if s then
		return s.score, s.level, s.quality
	end
	return nil
end

local function guidOf(unit)
	if not UnitGUID then
		return nil
	end
	local ok, guid = pcall(UnitGUID, unit)
	return ok and plain(guid) and type(guid) == "string" and guid or nil
end

local function isPlayer(unit)
	if not UnitIsPlayer then
		return false
	end
	local ok, v = pcall(UnitIsPlayer, unit)
	return ok and plain(v) and v == true
end

local function isSelf(unit)
	if not UnitIsUnit then
		return false
	end
	local ok, v = pcall(UnitIsUnit, unit, "player")
	return ok and plain(v) and v == true
end

-- Whether the game lets this player be inspected now: out of combat, close enough, and its own window not in use.
local function canAsk(unit)
	if busy() or not (NotifyInspect and CanInspect) then
		return false
	end
	if InspectFrame and InspectFrame.IsShown and InspectFrame:IsShown() then
		return false
	end
	local ok, can = pcall(CanInspect, unit)
	if not ok or not plain(can) or not can then
		return false
	end
	if CheckInteractDistance then
		local okNear, near = pcall(CheckInteractDistance, unit, 1)
		if okNear and plain(near) and near == false then
			return false
		end
	end
	return true
end

--- The score for a unit's tooltip: score, item level, quality when known. A player not read yet, or read long ago, is
--- inspected (one at a time, out of combat): "GEARSCORE" says when the answer is in, with the player's guid.
function G.For(unit)
	if not (unit and isPlayer(unit)) then
		return nil
	end
	local guid = guidOf(unit)
	if not guid then
		return nil
	end
	if isSelf(unit) then
		if busy() then
			return G.Known(guid)
		end
		local score, level, quality = G.Unit("player")
		if score then
			keep(guid, score, level, quality)
		end
		return G.Known(guid)
	end
	local s = seen[guid]
	local now = GetTime()
	if (not s or now - s.at > KEEP) and (not pending or now - pending.at > ANSWER) and now - last >= PAUSE and canAsk(unit) then
		local ok = pcall(NotifyInspect, unit)
		if ok then
			pending = { guid = guid, at = now, tries = 0 }
			last = now
		end
	end
	return G.Known(guid)
end

-- The unit a guid is on now, among the ones the game lets an add-on name.
local function unitOf(guid)
	for _, unit in ipairs({ "mouseover", "target", "focus" }) do
		if UnitExists then
			local ok, there = pcall(UnitExists, unit)
			if ok and plain(there) and there and guidOf(unit) == guid then
				return unit
			end
		end
	end
	return nil
end

local function finish()
	if InspectFrame and InspectFrame.IsShown and InspectFrame:IsShown() then
		return
	end
	if ClearInspectPlayer then
		pcall(ClearInspectPlayer)
	end
end

local function read()
	local p = pending
	if not p or busy() then
		pending = nil
		return
	end
	local unit = unitOf(p.guid)
	if not unit then
		pending = nil
		finish()
		return
	end
	local score, level, quality, whole = G.Unit(unit)
	if score and (whole or p.tries >= 3) then
		keep(p.guid, score, level, quality)
		pending = nil
		finish()
		ns.Send("GEARSCORE", p.guid, unit)
		return
	end
	-- Some pieces are still loading: a few looks more, then what there is.
	p.tries = p.tries + 1
	if p.tries > 4 then
		pending = nil
		finish()
		return
	end
	C_Timer.After(0.3, read)
end

pcall(ns.On, "INSPECT_READY", function(guid)
	if pending and plain(guid) and guid == pending.guid then
		C_Timer.After(0.1, read)
	end
end)

-- Your own gear changed: the next tooltip reads it again.
pcall(ns.On, "PLAYER_EQUIPMENT_CHANGED", function()
	local guid = guidOf("player")
	if guid then
		seen[guid] = nil
	end
end)

--- The line's text: "1,234  iLvl 62", the score in the colour of the gear's quality.
function G.Text(score, level, quality)
	local n = tostring(score)
	if BreakUpLargeNumbers then
		local ok, s = pcall(BreakUpLargeNumbers, score)
		if ok and plain(s) then
			n = s
		end
	end
	return ns.Hex(ns.QUALITY[quality or 1] or "ffffff", n) .. ns.Hex(ns.HEX.mist, "  iLvl " .. tostring(level))
end
