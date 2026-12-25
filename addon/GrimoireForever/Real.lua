-- Tarnished Undermine Reals: a dungeon boss gives each player its Reals once a day (one, a few bosses two or three),
-- and they stay on the corpse until you loot them. When a boss that still holds yours dies, Grimoire says so and keeps
-- a card up until the Real is yours (UI/RealCard.lua); the Dungeons page and /grim real show the day's bosses.
--
-- The game's own tables hold the Real twice: as a currency (number 3469, 165 at most) and as a coin, an item of the
-- same name (226404). They do not say which of the two a boss hands out, so Grimoire goes by neither alone: a Real in a
-- loot window is known by the currency's number, by the coin's, or by its name (a coin of another number is then
-- remembered), and what you hold is what the game counts of all of them. A Real that reaches you with no loot slot seen
-- for it, right after a boss died or its loot was closed, is that boss's.
--
-- Which bosses give them is not in the game's data. Grimoire starts from the list in Method.gg's guide (GUIDE below),
-- and for a dungeon the guide does not cover from a rule (a level 55 or higher boss, not a rare spawn, a quest's
-- summon or a world event's boss), and then goes by what it sees: a Real in a boss's loot makes that boss one that
-- gives it; a boss's loot without one, on a day you had not looted it, twice over, makes it one that does not. What it
-- learns is kept for the account. The day's list is kept for the character and is wiped at the game's daily reset.
local _, ns = ...

local CURRENCY = 3469 -- the Real in the game's table of currencies
local COIN = 226404 -- the coin of the same name in the game's item table
local CAP = 165 -- the most a character holds, by the currency's own row: the game is asked first
local NAME = "Tarnished Undermine Real"
local KNOWN = 2 -- what was learned before this is dropped: until 1.0.16 a Real in the loot was not recognised
local BOSS_LEVEL = 55
local LEARN = 2 -- loots with no Real before a boss counts as giving none
local WAIT = 180 -- seconds a boss stays on the card when the game cannot say whether its corpse has loot for you
local GRACE = 20 -- seconds before "no loot on this corpse" is believed

-- The bosses that give Reals and how many, as Method.gg's guide lists them ("Tarnished Undermine Reals in WoW Forever",
-- by Celz, December 1, 2026). By dungeon: pay = a boss the data has, by its creature; names = a boss it has not, by
-- name; with = a boss that shares one Real with another (one fight, two corpses); open = one the guide leaves
-- unconfirmed, which the rule decides. Any other boss of these dungeons gives none, by the guide.
local GUIDE = {
	["blackrock-depths"] = {
		pay = { [9056] = 1, [9017] = 1, [9016] = 1, [9033] = 1, [8983] = 1, [9537] = 1, [9502] = 1, [9156] = 1, [9938] = 1, [9019] = 2 },
		open = { [9039] = true },
	},
	["blackrock-spire"] = {
		pay = { [9196] = 1, [9236] = 1, [9237] = 1, [10596] = 1, [10584] = 1, [10220] = 1, [10268] = 1, [9568] = 3, [9816] = 1, [10429] = 1, [10430] = 1, [10363] = 3 },
	},
	["dire-maul"] = {
		pay = { [14354] = 1, [11490] = 1, [13280] = 1, [14327] = 1, [11492] = 1, [11501] = 3, [11489] = 1, [11487] = 1, [11488] = 1, [11496] = 1, [11486] = 1 },
	},
	["scholomance"] = {
		pay = { [10506] = 1, [10503] = 1, [11622] = 1, [10433] = 1, [10432] = 1, [10508] = 1, [10505] = 1, [11261] = 1, [10901] = 1, [10507] = 1, [10504] = 1, [10502] = 1, [1853] = 1 },
	},
	["stratholme"] = {
		pay = { [10516] = 1, [10808] = 1, [11032] = 1, [11143] = 1, [10997] = 1, [10811] = 1, [10812] = 1, [10437] = 1, [10436] = 1, [10438] = 1, [10435] = 1, [10439] = 1, [10440] = 2 },
		names = { { "Ezra Grimm", 1 } },
	},
	["the-temple-of-atalhakkar"] = {
		pay = { [8580] = 1, [5719] = 1, [5710] = 1, [5721] = 1, [5709] = 1, [8443] = 1 },
		with = { [5722] = 5719, [5720] = 5721 },
	},
	["blackmaw-hold"] = {
		pay = { [247234] = 1 },
		names = { { "Impaan the Imprisoner", 1 }, { "Bonesnout the Unbroken", 1 }, { "Withermaw", 1 }, { "Elder Shaman Bloodmane", 1 }, { "Blackmaw Behemoth", 1 }, { "Unbound Spirit", 1 } },
	},
	["shapers-terrace"] = {
		-- Cinder and Snowtalon, and Bolt and Vitrix by name: they give Reals since Blizzard's hotfix of December 15, 2026
		pay = { [261974] = 1, [262297] = 1 },
		names = { { "Titanosaur", 1 }, { "Venomridge", 1 }, { "Thunderhoof", 1 }, { "Direhorn Matriarch", 1 }, { "Izha'Rel and Tor'Rel", 1 }, { "Nanaya", 1 }, { "Bolt", 1 }, { "Vitrix", 1 } },
	},
}

local R = {}
ns.Real = R
R.ITEM, R.CURRENCY = COIN, CURRENCY

local pending = {} -- boss key -> { row, guid, at }
local order = {} -- the keys, in the order the bosses died
local window -- the loot window open now: { bosses = { key = row }, real = { slot = { { row, qty } } }, took = { key = true } }
local rows, byNpc, byName -- the bosses of the dungeons, built on first use
local toldCap = false
local quiet = {} -- boss key -> let go of in this visit: not asked about again
local ticking = false
local held -- how many Reals were held when last looked
local closing = 0 -- loot windows closed whose Reals are not settled yet
local lately = {} -- boss key -> when its loot window closed
local NEAR = 5 -- seconds after a boss's death or its loot within which a Real with no slot seen is its own

local function plain(v)
	return v ~= nil and not (issecretvalue and issecretvalue(v))
end

local function npcOf(guid)
	if not (plain(guid) and type(guid) == "string") then
		return nil
	end
	local kind, _, _, _, _, id = strsplit("-", guid)
	if kind ~= "Creature" and kind ~= "Vehicle" then
		return nil
	end
	return tonumber(id or "")
end

local function on()
	return ns.db ~= nil and ns.char ~= nil and ns.db.realReminder ~= false
end

--- At level 60 only: below it bosses give none, and nothing should be learned from that.
local function grown()
	local level = UnitLevel and UnitLevel("player")
	return plain(level) and type(level) == "number" and level >= 60
end

local function known()
	ns.db.realKnown = ns.db.realKnown or {}
	local k = ns.db.realKnown
	if k.v ~= KNOWN then
		-- every boss had been written down as giving none, because the Real was looked for as an item only
		k.none, k.corpse, k.v = {}, {}, KNOWN
	end
	k.pays = k.pays or {} -- boss key -> the most Reals seen in its loot
	k.none = k.none or {} -- boss key -> loots with no Real, on days it had not been looted
	k.corpse = k.corpse or {} -- npc id -> the key of a boss the data does not name
	k.names = k.names or {} -- such a boss's key -> { its name, the dungeon's name }
	return k
end

local function untilReset()
	local s
	if C_DateAndTime and C_DateAndTime.GetSecondsUntilDailyReset then
		local ok, v = pcall(C_DateAndTime.GetSecondsUntilDailyReset)
		s = ok and plain(v) and type(v) == "number" and v or nil
	end
	if not s and GetQuestResetTime then
		local ok, v = pcall(GetQuestResetTime)
		s = ok and plain(v) and type(v) == "number" and v or nil
	end
	if s and s > 0 and s <= 86400 then
		return s
	end
	return nil
end

--- The character's list for the day, wiped once the game's daily reset has passed.
local function today()
	ns.char.real = ns.char.real or {}
	local st = ns.char.real
	if st.v ~= KNOWN then
		st.day, st.v = {}, KNOWN
	end
	st.day = st.day or {}
	local now = time()
	if st.reset and now >= st.reset then
		st.day, st.reset, st.guess = {}, nil, nil
		quiet, toldCap = {}, false
	end
	local s = untilReset()
	if s then
		-- the game's own clock has the last word (a guessed day is replaced)
		if not st.reset or st.guess or math.abs(now + s - st.reset) > 120 then
			st.reset, st.guess = now + s, nil
		end
	elseif not st.reset then
		st.reset, st.guess = now + 86400, true
	end
	return st
end

local function flagged(boss, flag)
	return type(boss.f) == "string" and (("," .. boss.f .. ","):find("," .. flag .. ",", 1, true)) ~= nil
end

local function build()
	rows, byNpc, byName = {}, {}, {}
	for _, d in ipairs(ns.dungeons or {}) do
		if d.kind == "dungeon" and d.bosses then
			local late = (d.lo or 0) >= BOSS_LEVEL
			local guide = GUIDE[d.slug]
			for index, b in ipairs(d.bosses) do
				local ids, top = {}, b.hi or b.lo or 0
				if b.npcs then
					for _, n in ipairs(b.npcs) do
						ids[#ids + 1] = n[1]
						top = math.max(top, n[4] or n[3] or 0)
					end
				elseif b.id then
					ids[1] = b.id
				end
				local key = ids[1] or ("n:" .. b.n:lower())
				local lead = guide and guide.with and guide.with[key]
				local leader = lead and R.Row(lead)
				if leader then
					-- one fight, one Real, two corpses: one line for both
					leader.name = leader.name .. " and " .. b.n
					leader.indexes[index] = true
					leader.pair = true
					byName[b.n:lower()] = leader
					for _, id in ipairs(ids) do
						byNpc[id] = byNpc[id] or { row = leader, first = true }
					end
				else
					local pay
					if guide then
						pay = guide.pay[key]
						if pay == nil and not (guide.open and guide.open[key]) then
							pay = 0
						end
					end
					local row = {
						key = key,
						name = b.n,
						dungeon = d,
						place = d.name,
						index = index,
						indexes = { [index] = true },
						pay = pay, -- the guide's word: how many, 0 for none, nil where it has none
						-- the rule, where the guide has no word
						usual = not (flagged(b, "rare") or flagged(b, "quest") or flagged(b, "event")) and (top >= BOSS_LEVEL or (top == 0 and late)),
					}
					rows[#rows + 1] = row
					byName[b.n:lower()] = row
					for j, id in ipairs(ids) do
						-- several creatures: the first is the boss, unless any one of them is the fight
						byNpc[id] = byNpc[id] or { row = row, first = j == 1 or flagged(b, "oneOf") }
					end
				end
			end
			-- the bosses the guide names and the data does not: known by the name of their fight, then by their corpse
			for _, named in ipairs(guide and guide.names or {}) do
				local low = named[1]:lower()
				if not byName[low] then
					local row = { key = "n:" .. low, name = named[1], dungeon = d, place = d.name, pay = named[2], usual = true, named = true }
					rows[#rows + 1] = row
					byName[low] = row
				end
			end
		end
	end
	-- the bosses the data does not name, learned from their loot
	for key, who in pairs(known().names) do
		if not R.Row(key) then
			local row = { key = key, name = who[1], place = who[2], usual = true, learned = true }
			rows[#rows + 1] = row
			byName[who[1]:lower()] = byName[who[1]:lower()] or row
		end
	end
end

--- A boss by its key.
function R.Row(key)
	for _, row in ipairs(rows or {}) do
		if row.key == key then
			return row
		end
	end
	return nil
end

local function ready()
	if not rows then
		build()
	end
end

local function rowOfNpc(npc, onlyBoss)
	ready()
	local hit = byNpc[npc]
	if hit then
		return (not onlyBoss or hit.first) and hit.row or nil
	end
	local key = known().corpse[npc]
	return key and R.Row(key) or nil
end

--- Whether a boss is expected to hold a Real: what its loot has shown, else the rule.
local function expects(row)
	local k = known()
	if k.pays[row.key] then
		return true
	end
	if (k.none[row.key] or 0) >= LEARN then
		return false
	end
	if row.pay ~= nil then
		return row.pay > 0
	end
	return row.usual
end
R.Expects = expects

--- What the game says of the currency, or nil.
local function currency()
	local get = C_CurrencyInfo and C_CurrencyInfo.GetCurrencyInfo
	if not get then
		return nil
	end
	local ok, info = pcall(get, CURRENCY)
	return ok and type(info) == "table" and info or nil
end

--- The Real's name as this client writes it.
local function realName()
	local info = currency()
	local name = info and info.name
	return plain(name) and type(name) == "string" and name ~= "" and name or NAME
end

--- A coin of another number seen under the Real's name: counted from then on.
local function learnCoin(id)
	if type(id) == "number" and id > 0 and id ~= COIN and known().coin ~= id then
		known().coin = id
	end
end

--- How many Reals the character holds: the currency, and the coins in bags and bank.
function R.Held()
	local held = 0
	local info = currency()
	local q = info and info.quantity
	if plain(q) and type(q) == "number" and q > 0 then
		held = q
	end
	local count = C_Item and C_Item.GetItemCount or GetItemCount
	if count then
		for _, id in ipairs({ COIN, ns.db and known().coin or false }) do
			if id then
				local ok, n = pcall(count, id, true)
				if ok and plain(n) and type(n) == "number" and n > 0 then
					held = held + n
				end
			end
		end
	end
	return held
end

--- A coin under the Real's name in the bags, whatever its number.
local function lookInBags()
	local info = C_Container and C_Container.GetContainerItemInfo
	local size = C_Container and C_Container.GetContainerNumSlots
	if not (info and size) or (ns.db and known().coin) then
		return
	end
	local name = realName()
	for bag = 0, 5 do
		local ok, n = pcall(size, bag)
		for slot = 1, ok and plain(n) and type(n) == "number" and n or 0 do
			local fine, item = pcall(info, bag, slot)
			local link = fine and type(item) == "table" and item.hyperlink
			if plain(link) and type(link) == "string" and link:match("%[(.-)%]") == name and plain(item.itemID) then
				learnCoin(item.itemID)
				return
			end
		end
	end
end

--- The most a character holds.
function R.Cap()
	local info = currency()
	local most = info and info.maxQuantity
	return plain(most) and type(most) == "number" and most > 0 and most or CAP
end

local function changed()
	ns.Send("REAL")
end

local tick
--- While a boss waits, the corpses are looked at every few seconds.
local function watch()
	if ticking or not (C_Timer and C_Timer.After) then
		return
	end
	ticking = true
	C_Timer.After(3, function()
		ticking = false
		tick()
	end)
end

local function forget(key)
	pending[key] = nil
	for i = #order, 1, -1 do
		if order[i] == key then
			table.remove(order, i)
		end
	end
end

--- The dungeon the player is in, when it is one of the data's; the instance's own name else.
local function here()
	if not GetInstanceInfo then
		return nil
	end
	local name, kind, _, _, _, _, _, map = GetInstanceInfo()
	if not plain(name) then
		return nil
	end
	for _, d in ipairs(ns.dungeons or {}) do
		if d.kind == "dungeon" and ((plain(map) and d.map and d.map ~= 0 and d.map == map) or d.name == name) then
			return d, name, kind
		end
	end
	return nil, name, plain(kind) and kind or nil
end

--- A boss has died. guid: its corpse, when the game gave it.
local function killed(row, guid)
	if not row or not on() or not grown() then
		return
	end
	local st = today()
	if pending[row.key] then
		pending[row.key].guid = pending[row.key].guid or guid
		return
	end
	if st.day[row.key] ~= nil or quiet[row.key] or not expects(row) then
		return
	end
	if R.Held() >= R.Cap() then
		if not toldCap then
			toldCap = true
			ns.Print("you hold " .. R.Cap() .. " Tarnished Undermine Reals, the most a character can: bosses give you no more until you spend some.")
		end
		return
	end
	pending[row.key] = { row = row, guid = guid, at = GetTime() }
	order[#order + 1] = row.key
	ns.Print("loot your " .. ns.Hex(ns.HEX.gold, "Tarnished Undermine Real") .. " from " .. row.name .. ".")
	if PlaySound and SOUNDKIT and SOUNDKIT.MAP_PING then
		PlaySound(SOUNDKIT.MAP_PING)
	end
	R.hidden = nil
	watch()
	changed()
end

--- A boss the data does not name, by the name the game gives its fight: only where the data is thin or a Real was seen.
local function stranger(name)
	local d, place = here()
	local key = "n:" .. name:lower()
	local k = known()
	if not k.names[key] then
		if not (d and not GUIDE[d.slug] and (d.lo or 0) >= BOSS_LEVEL and #(d.bosses or {}) < 5) then
			return nil
		end
		k.names[key] = { name, d.name or place or "" }
	end
	ready()
	local row = R.Row(key)
	if not row then
		row = { key = key, name = k.names[key][1], place = k.names[key][2], usual = true, learned = true }
		rows[#rows + 1] = row
		byName[name:lower()] = byName[name:lower()] or row
	end
	return row
end

local function listen(event, fn)
	-- an event one client does not have must not stop the others
	pcall(ns.On, event, fn)
end

listen("UNIT_DIED", function(guid)
	if not on() then
		return
	end
	local npc = npcOf(guid)
	local row = npc and rowOfNpc(npc, true)
	if row then
		killed(row, guid)
	end
end)

local function fight(_, name, _, _, success)
	if not on() or not plain(name) or type(name) ~= "string" then
		return
	end
	if success ~= nil and (not plain(success) or success ~= 1) then
		return
	end
	ready()
	killed(byName[name:lower()] or stranger(name))
end
listen("ENCOUNTER_END", fight)
listen("BOSS_KILL", function(id, name)
	fight(id, name)
end)

--- A dead boss in front of you, when no event told of its death. Out of a fight only: a boss's guard can lie dead
--- while the boss still stands.
local function corpse(unit)
	if not on() or not UnitExists or not UnitExists(unit) or (InCombatLockdown and InCombatLockdown()) then
		return
	end
	local dead = UnitIsDead(unit)
	if not plain(dead) or not dead then
		return
	end
	local guid = UnitGUID(unit)
	local npc = npcOf(guid)
	local row = npc and rowOfNpc(npc)
	if row then
		killed(row, guid)
	end
end
listen("PLAYER_TARGET_CHANGED", function()
	corpse("target")
end)
listen("UPDATE_MOUSEOVER_UNIT", function()
	corpse("mouseover")
end)

-- The loot window ---------------------------------------------------------------------------------------------------

local function took(row, qty)
	local st = today()
	st.day[row.key] = (st.day[row.key] or 0) + qty
	local k = known()
	k.pays[row.key] = math.max(k.pays[row.key] or 0, st.day[row.key])
	k.none[row.key] = nil
	forget(row.key)
	if window then
		window.took[row.key] = true
		window.counted = (window.counted or 0) + qty
	end
	changed()
end

--- A boss's loot with no Real in it for you.
local function nothing(row)
	local st = today()
	if st.day[row.key] == nil then
		st.day[row.key] = 0
		local k = known()
		-- in a raid group a dungeon's bosses may give none: nothing is learned from it
		if not k.pays[row.key] and not (IsInRaid and IsInRaid()) then
			k.none[row.key] = (k.none[row.key] or 0) + 1
		end
	end
	forget(row.key)
	changed()
end

--- The boss of a Real that came with no loot slot seen for it: one that died a moment ago, or one whose loot was just
--- closed. Any other Real (a quest's, a trade's) is nobody's.
local function near()
	local now = GetTime()
	for i = #order, 1, -1 do
		local p = pending[order[i]]
		if p and now - p.at <= NEAR then
			return p.row
		end
	end
	local best, at
	for key, when in pairs(lately) do
		if now - when <= NEAR and (not at or when > at) and R.Row(key) then
			best, at = R.Row(key), when
		end
	end
	return best
end

--- Looks at what is held: more than last time, with no loot window to account for it, is a Real handed over.
local function settle()
	if not (ns.db and ns.char) then
		return
	end
	local now, was = R.Held(), held
	held = now
	if not was or now <= was or window or closing > 0 or not on() or not grown() then
		return
	end
	local row = near()
	if row then
		took(row, now - was)
	end
end

--- The boss a Real belongs to when the game names no corpse for it: the one waiting whose corpse is your target, the
--- only one waiting, or the last to die.
local function waiting()
	local target = UnitGUID and UnitGUID("target")
	for _, key in ipairs(order) do
		local p = pending[key]
		if p and p.guid and plain(target) and p.guid == target then
			return p.row
		end
	end
	local key = order[#order]
	return key and pending[key] and pending[key].row or nil
end

--- Whether a slot of the loot window is a Real, and how many: the currency, the coin, or a thing of that name.
local function realSlot(slot)
	local link = GetLootSlotLink and GetLootSlotLink(slot)
	link = plain(link) and type(link) == "string" and link or nil
	local name, qty, cur
	if GetLootSlotInfo then
		local _
		_, name, qty, cur = GetLootSlotInfo(slot)
	end
	qty = plain(qty) and type(qty) == "number" and qty > 0 and qty or 1
	if plain(cur) and cur == CURRENCY then
		return true, qty
	end
	if link and tonumber(link:match("currency:(%d+)")) == CURRENCY then
		return true, qty
	end
	local item = link and tonumber(link:match("item:(%d+)")) or nil
	if item and (item == COIN or item == known().coin) then
		return true, qty
	end
	local called = link and link:match("%[(.-)%]") or (plain(name) and type(name) == "string" and name) or nil
	if called and called == realName() then
		learnCoin(item)
		return true, qty
	end
	return false, qty
end

local function scan()
	if not on() or not grown() or not GetNumLootItems then
		return
	end
	local n = GetNumLootItems()
	if not plain(n) or type(n) ~= "number" then
		return
	end
	if not window then
		window = { bosses = {}, real = {}, took = {}, held = R.Held() }
		held = window.held
	end
	for slot = 1, n do
		local real, count = realSlot(slot)
		local from, strangers = {}, {}
		if GetLootSourceInfo then
			local src = { GetLootSourceInfo(slot) }
			for i = 1, #src, 2 do
				local npc = npcOf(src[i])
				local row = npc and rowOfNpc(npc)
				if row then
					from[#from + 1] = { row = row, qty = plain(src[i + 1]) and type(src[i + 1]) == "number" and src[i + 1] or 1 }
					window.bosses[row.key] = row
				elseif npc then
					strangers[#strangers + 1] = npc
				end
			end
		end
		if real and not window.real[slot] then
			if #from == 0 then
				local row = waiting()
				if row then
					from[1] = { row = row, qty = count }
					window.bosses[row.key] = row
					-- a boss the data does not name is known by its corpse from now on
					if (row.learned or row.named) and #strangers == 1 then
						known().corpse[strangers[1]] = row.key
					end
				end
			end
			if #from > 0 then
				window.real[slot] = from
				local st, k = today(), known()
				for _, f in ipairs(from) do
					k.pays[f.row.key] = math.max(k.pays[f.row.key] or 0, f.qty)
					k.none[f.row.key] = nil
					-- seen in the loot: it waits on the card even if no event told of the death
					if st.day[f.row.key] == nil and not pending[f.row.key] then
						pending[f.row.key] = { row = f.row, at = GetTime() }
						order[#order + 1] = f.row.key
						quiet[f.row.key] = nil
						watch()
					end
				end
				changed()
			end
		end
	end
	if not GetLootSourceInfo then
		-- no word on where a stack comes from: the corpse is the dead target
		local npc = UnitGUID and npcOf(UnitGUID("target"))
		local row = npc and UnitIsDead and UnitIsDead("target") and rowOfNpc(npc)
		if row then
			window.bosses[row.key] = row
		end
	end
end

listen("LOOT_READY", scan)
listen("LOOT_OPENED", scan)
listen("LOOT_SLOT_CLEARED", function(slot)
	local from = window and plain(slot) and window.real[slot]
	if not from then
		return
	end
	window.real[slot] = nil
	for _, f in ipairs(from) do
		took(f.row, f.qty)
	end
end)

local function closed(w)
	-- a Real that reached the bags though no slot was seen to empty
	local gained = R.Held() - (w.held or 0) - (w.counted or 0)
	for slot, from in pairs(w.real) do
		for _, f in ipairs(from) do
			if gained >= f.qty and not w.took[f.row.key] then
				gained = gained - f.qty
				w.real[slot] = nil
				took(f.row, f.qty)
				w.took[f.row.key] = true
			end
		end
	end
	local left = {}
	for _, from in pairs(w.real) do
		for _, f in ipairs(from) do
			if not w.took[f.row.key] then
				left[#left + 1] = f.row.name
				w.kept = w.kept or {}
				w.kept[f.row.key] = true
			end
		end
	end
	if #left > 0 then
		ns.Print("your " .. ns.Hex(ns.HEX.gold, "Tarnished Undermine Real") .. " is still on " .. table.concat(left, ", ") .. ".")
		R.hidden = nil
	end
	local now = GetTime()
	for key, row in pairs(w.bosses) do
		lately[key] = now
		-- of two corpses that share a Real, the empty one says nothing
		if not w.took[key] and not (w.kept and w.kept[key]) and not row.pair then
			nothing(row)
		end
	end
	held = R.Held()
	lookInBags()
	changed()
end

listen("LOOT_CLOSED", function()
	local w = window
	window = nil
	if not w then
		return
	end
	-- what you hold settles a moment after the window closes
	closing = closing + 1
	C_Timer.After(0.5, function()
		closing = closing - 1
		closed(w)
	end)
end)

-- A Real with no loot slot seen for it: the game's word on the currency, or the bags.
listen("CURRENCY_DISPLAY_UPDATE", function(kind)
	if kind == nil or (plain(kind) and kind == CURRENCY) then
		settle()
	end
end)
listen("BAG_UPDATE_DELAYED", settle)

-- Corpses with nothing on them, and leaving --------------------------------------------------------------------------

--- Lets go of the bosses whose corpse has no loot for you (the game says so), or that have waited long with no word.
function R.Tidy()
	local now = GetTime()
	local any = false
	for _, key in ipairs({ unpack(order) }) do
		local p = pending[key]
		if p then
			local has
			if p.guid and CanLootUnit and not p.row.pair then
				local ok, hasLoot = pcall(CanLootUnit, p.guid)
				if ok and plain(hasLoot) and type(hasLoot) == "boolean" then
					has = hasLoot
				end
			end
			-- a corpse needs a moment before the game knows its loot
			if (has == false and now - p.at > GRACE) or (has == nil and now - p.at > WAIT) then
				forget(key)
				quiet[key] = true
				any = true
			end
		end
	end
	if any then
		changed()
	end
	if #order > 0 then
		watch()
	end
end
tick = R.Tidy

local function left()
	if not on() then
		return
	end
	local inside = IsInInstance and IsInInstance()
	if plain(inside) and not inside and #order > 0 then
		local names = {}
		for _, key in ipairs(order) do
			if pending[key] then
				names[#names + 1] = pending[key].row.name
			end
		end
		pending, order, quiet = {}, {}, {}
		if #names > 0 then
			ns.Print("you left " .. (#names == 1 and "a Tarnished Undermine Real" or (#names .. " Tarnished Undermine Reals")) .. " behind: " .. table.concat(names, ", ") .. ".")
		end
		changed()
	end
end
listen("PLAYER_ENTERING_WORLD", left)
listen("ZONE_CHANGED_NEW_AREA", left)

-- What the pages ask --------------------------------------------------------------------------------------------------

--- The bosses still holding a Real, in the order they died.
function R.Pending()
	local out = {}
	for _, key in ipairs(order) do
		if pending[key] then
			out[#out + 1] = pending[key].row
		end
	end
	return out
end

--- A dungeon's boss today: "looted" and how many, "waiting" (dead, the Real still on it), "none" (its loot had none for
--- you today), or nil; then whether it is expected to hold one.
function R.Boss(d, index)
	if not (on() and d and d.kind == "dungeon") then
		return nil, false
	end
	ready()
	for _, row in ipairs(rows) do
		if row.dungeon == d and row.indexes and row.indexes[index] then
			local got = today().day[row.key]
			if pending[row.key] then
				return "waiting", true
			elseif got and got > 0 then
				return "looted", true, got
			elseif got == 0 then
				return "none", expects(row)
			end
			return nil, expects(row)
		end
	end
	return nil, false
end

--- A dungeon's day: bosses looted, bosses expected to hold a Real, Reals looted, Reals its bosses hold in all.
function R.Count(d)
	if not (ns.db and ns.char) then
		return 0, 0, 0, 0
	end
	ready()
	local st, k = today(), known()
	local looted, all, reals, of = 0, 0, 0, 0
	for _, row in ipairs(rows) do
		if row.dungeon == d or (not row.dungeon and row.place == d.name) then
			local got = st.day[row.key]
			if got and got > 0 then
				looted, reals = looted + 1, reals + got
			end
			if expects(row) or (got and got > 0) then
				all = all + 1
				of = of + math.max(row.pay or 1, k.pays[row.key] or 0, got or 0, 1)
			end
		end
	end
	return looted, all, reals, of
end

local function span(s)
	local h, m = math.floor(s / 3600), math.floor(s % 3600 / 60)
	return h > 0 and (h .. " h " .. m .. " min") or (m .. " min")
end

--- /grim real: what you hold, each dungeon's day, what is left where you are.
function R.Report()
	if not (ns.db and ns.char) then
		return
	end
	ready()
	local st = today()
	ns.Print("Tarnished Undermine Reals: " .. R.Held() .. " held, " .. R.Cap() .. " at most.")
	if not grown() then
		print("  Dungeon bosses give them at level 60.")
		return
	end
	local mine = here()
	local any = false
	for _, d in ipairs(ns.dungeons or {}) do
		if d.kind == "dungeon" then
			local looted, all = R.Count(d)
			if all > 0 and (looted > 0 or d == mine) then
				any = true
				local line = "  " .. d.name .. ": " .. looted .. " of " .. all .. " bosses looted today"
				if d == mine and looted < all then
					local todo = {}
					for _, row in ipairs(rows) do
						if (row.dungeon == d or (not row.dungeon and row.place == d.name)) and expects(row) and not ((st.day[row.key] or 0) > 0) and st.day[row.key] ~= 0 then
							todo[#todo + 1] = row.name
						end
					end
					if #todo > 0 then
						line = line .. ". Left: " .. table.concat(todo, ", ")
					end
				end
				print(line .. ".")
			end
		end
	end
	if not any then
		print("  None looted today.")
	end
	local s = untilReset()
	if s then
		print("  The day ends in " .. span(s) .. ".")
	end
	if ns.db.realReminder == false then
		print("  The reminder is off: turn it on in /grim, Options.")
	end
end

--- Hides the card until the next boss dies.
function R.Dismiss()
	R.hidden = true
	changed()
end

ns.Listen("LOGIN", function()
	if on() then
		today()
		lookInBags()
		held = R.Held()
	end
end)
