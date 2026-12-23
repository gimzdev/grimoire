-- Experience and gold per hour: what this character gained since the count began, over the time played since.
-- The count is the play session's. It goes on through a reload or a short absence and begins again after fifteen
-- minutes away, or when you say so. Experience is what the game adds to your bar, a level gained included. Gold is
-- the money you hold now against the money you held then: what you earned less what you spent, so a purchase counts
-- against it, and the two are kept apart for whoever wants to see them.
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

--- The count: { played, xp, earned, spent, net }, and the two rates per hour once the count is a minute old.
function H.Count()
	local st = state()
	if not (st and st.at) then
		return nil
	end
	local c = { played = st.played or 0, xp = st.xp or 0, earned = st.earned or 0, spent = st.spent or 0 }
	c.net = c.earned - c.spent
	if c.played >= H.WARM then
		c.xpRate = c.xp / c.played * 3600
		c.goldRate = c.net / c.played * 3600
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
		if d > 0 then
			st.earned = (st.earned or 0) + d
		elseif d < 0 then
			st.spent = (st.spent or 0) - d
		end
	end
	last.money = now
	ns.Send("HOURLY")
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
