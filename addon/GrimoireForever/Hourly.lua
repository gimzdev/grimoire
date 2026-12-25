-- Experience and gold per hour: what this character gained since the count began, over the time played since.
-- The count is the play session's. It goes on through a reload or a short absence and begins again after fifteen
-- minutes away, or when you say so. Experience is what the game adds to your bar, a level gained included.
-- Gold is two things. Coin: the money you hold now against the money you held then, what you earned less what you
-- spent, so a purchase counts against it. And loot: each item that drops for you, at what it would sell for. That is
-- the lowest price of your last look at the auction house when the item can go there and the price beats a vendor's,
-- and what a vendor pays for the rest. An item counts once: sold to a vendor, its coin takes the place of its worth;
-- disenchanted, what it gave does. The mailbox only moves gold that was made before (an auction's price, a friend's
-- coin), so its gold counts for nothing.
-- Nothing is read while the pill is off (UI/HourlyPill.lua shows it; Options or /grim hour turns it on and off).
local _, ns = ...

local H = {}
ns.Hourly = H

H.GAP = 900 -- seconds away after which a new count begins
H.WARM = 60 -- seconds before a rate is given: an hour's worth made from a few seconds says nothing
local STEP = 60 -- the most one tick adds to the time played: a clock that jumps (the computer slept) adds no hours

local last = {} -- what the game said last: xp, max, money
local clock -- GetTime() at the last tick
local ticker

local GRACE = 2 -- seconds a merchant's or the mailbox's last coins and items may take to arrive after its window closed
local DISENCHANT = 13262
local bags -- what the bags held at the last look: item id -> how many
local sold = {} -- what this visit to a merchant took out of the loot, to give back on a buyback: id -> { n, sum }
local sellUntil, mailUntil, breakUntil, lootUntil = 0, 0, 0, 0 -- GetTime() until which each of the four is going on

local itemInfo = (C_Item and C_Item.GetItemInfo) or GetItemInfo
local slotsOf = (C_Container and C_Container.GetContainerNumSlots) or GetContainerNumSlots
local slotInfo = C_Container and C_Container.GetContainerItemInfo

local function plain(v)
	return v ~= nil and not (issecretvalue and issecretvalue(v))
end

local function number(v)
	return plain(v) and type(v) == "number"
end

function H.On()
	return ns.db ~= nil and ns.db.hourly ~= false
end

local function state()
	if not ns.char then
		return nil
	end
	ns.char.hourly = ns.char.hourly or {}
	return ns.char.hourly
end

--- What the game says now, as the mark the next change is measured from.
local function mark()
	local xp, max = UnitXP and UnitXP("player"), UnitXPMax and UnitXPMax("player")
	last.xp, last.max = number(xp) and xp or nil, number(max) and max or nil
	local money = GetMoney and GetMoney()
	last.money = number(money) and money or nil
	clock = GetTime()
end

--- Begins the count again, from now.
function H.Begin()
	local st = state()
	if not st then
		return
	end
	st.at, st.seen, st.played, st.xp, st.earned, st.spent = time(), time(), 0, 0, 0, 0
	st.loot, st.items, st.moved = 0, nil, 0
	mark()
	ns.Send("HOURLY")
end

--- Whether this character still gains experience.
function H.Levels()
	local level = UnitLevel and UnitLevel("player")
	local top = (GetMaxPlayerLevel and GetMaxPlayerLevel()) or 60
	return number(level) and level < top and last.max ~= nil and last.max > 0
end

--- "xp" or "gold": what the pill shows. A character at the last level has gold alone.
function H.View()
	local st = state()
	if not H.Levels() then
		return "gold"
	end
	return st and st.view == "gold" and "gold" or "xp"
end

--- Experience, or gold: the other one.
function H.Switch()
	local st = state()
	if not (st and H.Levels()) then
		return
	end
	st.view = H.View() == "xp" and "gold" or "xp"
	ns.Send("HOURLY")
end

--- The count: { played, xp, earned, spent, net (the coin), loot, gold (coin and loot), moved (the mailbox's coin, not
--- counted) }, and the two rates per hour once the count is a minute old.
function H.Count()
	local st = state()
	if not (st and st.at) then
		return nil
	end
	local c = { played = st.played or 0, xp = st.xp or 0, earned = st.earned or 0, spent = st.spent or 0, loot = st.loot or 0, moved = st.moved or 0 }
	c.net = c.earned - c.spent
	c.gold = c.net + c.loot
	if c.played >= H.WARM then
		c.xpRate = c.xp / c.played * 3600
		c.goldRate = c.gold / c.played * 3600
	end
	return c
end

--- Seconds to the next level at the pace of the count; nil when there is no pace to go by.
function H.ToLevel()
	local c = H.Count()
	if not (c and c.xpRate and c.xpRate > 0 and H.Levels() and last.xp) then
		return nil
	end
	return math.max(0, last.max - last.xp) / c.xpRate * 3600
end

-- Experience: the bar's new value less the old one. A level gained shows as a new size of the bar, or as a value
-- that went down: then it is the rest of the old level and what the new one already holds.
local function experience()
	local st = state()
	if not (st and st.at and H.On()) then
		return
	end
	local xp, max = UnitXP("player"), UnitXPMax("player")
	if not (number(xp) and number(max)) then
		return
	end
	if last.xp and last.max then
		local gain
		if max ~= last.max or xp < last.xp then
			gain = (last.max - last.xp) + xp
		else
			gain = xp - last.xp
		end
		if gain > 0 then
			st.xp = (st.xp or 0) + gain
		end
	end
	last.xp, last.max = xp, max
	ns.Send("HOURLY")
end

local function money()
	local st = state()
	if not (st and st.at and H.On()) then
		return
	end
	local now = GetMoney()
	if not number(now) then
		return
	end
	if last.money then
		local d = now - last.money
		if GetTime() < mailUntil then
			-- the mailbox: gold made before this count, or only passing through
			st.moved = (st.moved or 0) + d
		elseif d > 0 then
			st.earned = (st.earned or 0) + d
		elseif d < 0 then
			st.spent = (st.spent or 0) - d
		end
	end
	last.money = now
	ns.Send("HOURLY")
end

-- Loot ---------------------------------------------------------------------------------------------------------------
-- The game says each item you loot in a line of chat ("You receive loot: [Thorium Ore]x2."): that line is the count.
-- What a quest, a vendor, the mailbox or a craft puts in your bags comes in other words and is no loot. The bags are
-- read for two things only: what leaves them at a merchant or under a disenchant, and what comes into them when the
-- game keeps a loot line from add-ons (it guards chat in some fights).

local AUCTIONED = { [0] = true, [2] = true, [3] = true } -- how an item binds: not at all, when equipped, when used
local WEAPON, ARMOR = 2, 4 -- the game's item classes: a white weapon or piece of armour sells to a vendor

--- What one of an item is worth, in copper, and whether that is its price at the auction house. An item or its link.
--- Nil while the game does not know the item.
function H.Worth(item)
	if not itemInfo then
		return nil
	end
	local name, _, quality, _, _, _, _, _, _, _, sell, class, _, bind = itemInfo(item)
	if not plain(name) then
		return nil
	end
	sell = number(sell) and sell or 0
	local id = type(item) == "number" and item or tonumber(tostring(item):match("item:(%d+)"))
	local price = id and ns.Auction and ns.Auction.Price and ns.Auction.Price(id)
	if number(price) and price > sell and number(quality) and quality > 0 and number(bind) and AUCTIONED[bind] and not (quality == 1 and number(class) and (class == WEAPON or class == ARMOR)) then
		return price, true
	end
	return sell, false
end

--- Counts loot: count of an item, at what one is worth now.
local function credit(st, id, count, link, tries)
	local unit, auction = H.Worth(link or id)
	if unit == nil then
		-- the game does not have the item yet: asked for, and looked at again in a second, three times at most
		if C_Item and C_Item.RequestLoadItemDataByID then
			C_Item.RequestLoadItemDataByID(id)
		end
		if (tries or 0) < 3 and C_Timer and C_Timer.After then
			local at = st.at
			C_Timer.After(1, function()
				local now = state()
				if now and now.at == at and H.On() then
					credit(now, id, count, link, (tries or 0) + 1)
				end
			end)
		end
		return
	end
	if unit <= 0 or count <= 0 then
		return
	end
	st.items = st.items or {}
	local e = st.items[id] or { n = 0, sum = 0 }
	st.items[id] = e
	e.n, e.sum, e.auction = e.n + count, e.sum + unit * count, auction or nil
	st.loot = (st.loot or 0) + unit * count
	ns.Send("HOURLY")
end

--- Takes count of an item out of the loot counted, at the average it went in for. Returns how many and how much.
local function uncredit(st, id, count)
	local e = st.items and st.items[id]
	if not e or e.n <= 0 then
		return 0, 0
	end
	local n = math.min(count, e.n)
	local value = n == e.n and e.sum or math.floor(e.sum * n / e.n + 0.5)
	e.n, e.sum = e.n - n, e.sum - value
	if e.n <= 0 then
		st.items[id] = nil
	end
	st.loot = math.max(0, (st.loot or 0) - value)
	return n, value
end

--- The loot counted, the most valuable first: { id, n, sum, auction } each, limit of them at most.
function H.Loot(limit)
	local st = state()
	local out = {}
	for id, e in pairs(st and st.items or {}) do
		out[#out + 1] = { id = id, n = e.n, sum = e.sum, auction = e.auction }
	end
	table.sort(out, function(a, b)
		if a.sum ~= b.sum then
			return a.sum > b.sum
		end
		return a.id < b.id
	end)
	for i = #out, (limit or #out) + 1, -1 do
		out[i] = nil
	end
	return out
end

--- What the bags hold: item id -> how many.
local function look()
	local now = {}
	if not slotsOf then
		return now
	end
	for bag = 0, ns.LastBag() do
		local slots = slotsOf(bag)
		for slot = 1, number(slots) and slots or 0 do
			local id, count
			if slotInfo then
				local info = slotInfo(bag, slot)
				if info then
					id, count = info.itemID, info.stackCount
				end
			elseif GetContainerItemInfo then
				local _, n, _, _, _, _, _, _, _, itemID = GetContainerItemInfo(bag, slot)
				id, count = itemID, n
			end
			if number(id) and number(count) then
				now[id] = (now[id] or 0) + count
			end
		end
	end
	return now
end

local function bagsChanged()
	local st = state()
	if not (st and st.at and H.On()) then
		bags = nil
		return
	end
	local was, now = bags, look()
	bags = now
	if not was then
		return
	end
	local t = GetTime()
	local selling, breaking, looting = t < sellUntil, t < breakUntil, t < lootUntil
	if not (selling or breaking or looting) then
		return
	end
	local changed = false
	-- What left: sold to the merchant, or disenchanted. Its coin, or its dust, is what counts from here on.
	if selling or breaking then
		for id, n in pairs(was) do
			local gone = n - (now[id] or 0)
			if gone > 0 then
				local took, value = uncredit(st, id, gone)
				if took > 0 then
					changed = true
					if selling then
						local s = sold[id] or { n = 0, sum = 0 }
						sold[id] = s
						s.n, s.sum = s.n + took, s.sum + value
					end
				end
			end
		end
		if breaking then
			breakUntil = 0 -- one disenchant, one item
		end
	end
	for id, n in pairs(now) do
		local came = n - (was[id] or 0)
		if came > 0 then
			local s = selling and sold[id]
			if s and s.n > 0 then
				-- bought back: it is loot again, for what it was counted
				local back = math.min(came, s.n)
				local value = back == s.n and s.sum or math.floor(s.sum * back / s.n + 0.5)
				s.n, s.sum = s.n - back, s.sum - value
				st.items = st.items or {}
				local e = st.items[id] or { n = 0, sum = 0 }
				st.items[id] = e
				e.n, e.sum = e.n + back, e.sum + value
				st.loot = (st.loot or 0) + value
				changed = true
			elseif looting and not selling then
				credit(st, id, came)
			end
		end
	end
	if changed then
		ns.Send("HOURLY")
	end
end

-- "You receive loot: %sx%d." as this client words it, turned into a pattern that gives the link and the number.
local function pattern(text)
	text = text:gsub("%%%d+%$", "%%") -- "%1$s", as some languages write it, is "%s"
	text = text:gsub("[%^%$%(%)%.%[%]%*%+%-%?]", "%%%0")
	text = text:gsub("%%s", "(.+)"):gsub("%%d", "(%%d+)")
	return "^" .. text .. "$"
end
local MANY, ONE

local function looted(text)
	local st = state()
	if not (st and st.at and H.On()) then
		return
	end
	if not (plain(text) and type(text) == "string") then
		-- a line the game keeps from add-ons: what comes into the bags in the next moment is the loot
		lootUntil = GetTime() + GRACE
		bags = bags or look()
		return
	end
	MANY = MANY or pattern(type(LOOT_ITEM_SELF_MULTIPLE) == "string" and LOOT_ITEM_SELF_MULTIPLE or "You receive loot: %sx%d.")
	ONE = ONE or pattern(type(LOOT_ITEM_SELF) == "string" and LOOT_ITEM_SELF or "You receive loot: %s.")
	local link, count = text:match(MANY)
	if not link then
		link, count = text:match(ONE), 1
	end
	local id = link and tonumber(link:match("|Hitem:(%d+)"))
	if id then
		credit(st, id, tonumber(count) or 1, link)
	end
end

local function tick()
	local st = state()
	if not (st and st.at and H.On()) then
		return
	end
	local now = GetTime()
	local dt = now - (clock or now)
	clock = now
	if dt > 0 then
		st.played = (st.played or 0) + math.min(dt, STEP)
	end
	st.seen = time()
end

--- Starts or stops the count as the setting says. A count left less than fifteen minutes ago goes on.
function H.Update()
	local st = state()
	if not st then
		return
	end
	if not H.On() then
		if ticker then
			ticker:Cancel()
			ticker = nil
		end
		-- off: the next count begins anew
		st.at, st.seen = nil, nil
		return
	end
	if not st.at or not st.seen or time() - st.seen > H.GAP then
		H.Begin()
	else
		mark()
	end
	bags = look()
	if not ticker and C_Timer and C_Timer.NewTicker then
		ticker = C_Timer.NewTicker(1, tick)
	end
end

--- "45.2k", "1.25M": a rate short enough for the pill.
function H.Short(n)
	n = math.floor((n or 0) + 0.5)
	if n >= 1000000 then
		return string.format("%.2fM", n / 1000000)
	elseif n >= 100000 then
		return string.format("%dk", math.floor(n / 1000 + 0.5))
	elseif n >= 1000 then
		return string.format("%.1fk", n / 1000)
	end
	return tostring(n)
end

--- Money with its sign; a rate of a gold or more is given to the silver.
function H.Coins(copper, rate)
	copper = math.floor((copper or 0) + (copper and copper < 0 and -0.5 or 0.5))
	local size = math.abs(copper)
	if rate and size >= 10000 then
		size = math.floor(size / 100 + 0.5) * 100
	end
	return (copper < 0 and size > 0 and "-" or "") .. ns.Money(size)
end

--- Gold as plain letters, for a line too small for the game's coin pictures: "12g 40s", "40s 12c", "8c". From a hundred
--- gold, gold alone. rate: a rate of a gold or more is rounded to the silver.
function H.Plain(copper, rate)
	copper = math.floor((copper or 0) + (copper and copper < 0 and -0.5 or 0.5))
	local v = math.abs(copper)
	if rate and v >= 10000 then
		v = math.floor(v / 100 + 0.5) * 100
	end
	local g, s, c = math.floor(v / 10000), math.floor(v % 10000 / 100), v % 100
	local text
	if g >= 100 then
		text = (BreakUpLargeNumbers and BreakUpLargeNumbers(g) or g) .. "g"
	elseif g > 0 then
		text = g .. "g" .. (s > 0 and (" " .. s .. "s") or "")
	elseif s > 0 then
		text = s .. "s" .. (c > 0 and (" " .. c .. "c") or "")
	else
		text = c .. "c"
	end
	return (copper < 0 and v > 0 and "-" or "") .. text
end

--- "1 h 12 min", "38 min", "under a minute".
function H.Span(seconds)
	seconds = math.max(0, math.floor((seconds or 0) + 0.5))
	if seconds >= 3600 then
		return string.format("%d h %02d min", math.floor(seconds / 3600), math.floor(seconds % 3600 / 60))
	elseif seconds >= 60 then
		return math.floor(seconds / 60) .. " min"
	end
	return "under a minute"
end

--- /grim hour: on or off. /grim hour reset: the count begins again. /grim hour xp, /grim hour gold: what it shows.
function H.Command(rest)
	rest = (rest or ""):lower():gsub("^%s+", ""):gsub("%s+$", "")
	if rest == "reset" or rest == "restart" or rest == "new" then
		if not H.On() then
			ns.db.hourly = true
		end
		H.Update()
		H.Begin()
		ns.Print("the count per hour begins again.")
	elseif rest == "xp" or rest == "gold" then
		ns.db.hourly = true
		H.Update()
		local st = state()
		if rest == "xp" and not H.Levels() then
			ns.Print("this character gains no more experience: the pill shows gold per hour.")
		elseif st then
			st.view = rest
		end
	else
		ns.db.hourly = not H.On()
		H.Update()
		ns.Print(H.On() and "experience and gold per hour: on. Click the pill for one or the other." or "experience and gold per hour: off.")
	end
	if ns.RefreshOptions then
		ns.RefreshOptions()
	end
	ns.Send("HOURLY")
end

ns.On("PLAYER_XP_UPDATE", function(unit)
	if unit == nil or unit == "player" then
		experience()
	end
end)
ns.On("PLAYER_MONEY", money)
ns.On("CHAT_MSG_LOOT", looted)
ns.On("BAG_UPDATE_DELAYED", bagsChanged)
ns.On("MERCHANT_SHOW", function()
	sold, sellUntil = {}, math.huge
end)
ns.On("MERCHANT_CLOSED", function()
	if sellUntil == math.huge then
		sellUntil = GetTime() + GRACE
	end
end)
ns.On("MAIL_SHOW", function()
	mailUntil = math.huge
end)
ns.On("MAIL_CLOSED", function()
	if mailUntil == math.huge then
		mailUntil = GetTime() + GRACE
	end
end)
ns.On("UNIT_SPELLCAST_SUCCEEDED", function(unit, _, spell)
	if plain(unit) and unit == "player" and plain(spell) and spell == DISENCHANT then
		breakUntil = GetTime() + GRACE
	end
end)
