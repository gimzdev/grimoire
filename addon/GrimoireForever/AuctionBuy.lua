-- The auction house, buying side: a search by name, category, level, rarity and "usable by you" with what each thing
-- costs now, buying it, and your own auctions with the ones somebody has undercut, to cancel. Auction.lua keeps the
-- prices and looks one item's auctions up; UI/AuctionShop.lua and UI/AuctionCancel.lua draw the Shopping and
-- Cancelling pages.
--
-- Within the game's rules, as Blizzard's own auction window works: a search goes out when you press Enter or click, the
-- game's limit on questions is kept (a question waits until the auction house takes one), and every purchase and every
-- cancellation is one click of yours: the game buys and cancels nothing without one. A commodity is bought at the
-- price the game quotes for it, shown before you confirm. "Check prices" asks once for each thing you have on sale.
--
-- Everything asked of the game here is looked for first and called protected: a client without one of these calls
-- loses that button, not the auction house.
local _, ns = ...

local A = ns.Auction
local AH = C_AuctionHouse

local RECENT = 12 -- searches kept
local ANSWER = 8 -- seconds to wait for the auction house to answer one question

local function plain(v)
	return v ~= nil and not (issecretvalue and issecretvalue(v))
end

-- A game function that may be missing or refuse: ok, then what it returned.
local function try(fn, ...)
	if type(fn) ~= "function" then
		return false
	end
	return pcall(fn, ...)
end

local function ready()
	if not (AH and AH.IsThrottledMessageSystemReady) then
		return true
	end
	local ok, v = pcall(AH.IsThrottledMessageSystemReady)
	return not ok or v == true
end

-- An event this client may not have: registering one it does not know raises an error.
local function on(event, fn)
	pcall(ns.On, event, fn)
end

local function money()
	local m = GetMoney and GetMoney() or 0
	return plain(m) and type(m) == "number" and m or 0
end

local function priceSorts()
	local order = Enum and Enum.AuctionHouseSortOrder
	local out = {}
	if order and order.Price ~= nil then
		out[#out + 1] = { sortOrder = order.Price, reverseSort = false }
	end
	return out
end

--- A key for an auction house item key: the item, its level and its suffix.
local function keyOf(key)
	if type(key) ~= "table" or not plain(key.itemID) then
		return nil
	end
	return key.itemID .. ":" .. (plain(key.itemLevel) and key.itemLevel or 0) .. ":" .. (plain(key.itemSuffix) and key.itemSuffix or 0)
end
A.KeyOf = keyOf

-- What the auction house says of an item key: name, icon, quality, commodity (nil until the game has loaded it).
local function keyInfo(key)
	local ok, info = try(AH and AH.GetItemKeyInfo, key)
	if ok and type(info) == "table" and plain(info.itemName) and info.itemName ~= "" then
		return info.itemName, info.iconFileID, plain(info.quality) and info.quality or 1, info.isCommodity == true, true
	end
	-- Not loaded yet: what the item data gives meanwhile.
	local getInfo = (C_Item and C_Item.GetItemInfo) or GetItemInfo
	local instant = (C_Item and C_Item.GetItemInfoInstant) or GetItemInfoInstant
	local name, quality, icon
	if getInfo and plain(key.itemID) then
		local ok2, n, _, q, _, _, _, _, _, _, tex = pcall(getInfo, key.itemID)
		if ok2 and plain(n) then
			name, quality, icon = n, plain(q) and q or nil, plain(tex) and tex or nil
		end
	end
	if not icon and instant and plain(key.itemID) then
		local ok3, _, _, _, _, tex = pcall(instant, key.itemID)
		icon = ok3 and plain(tex) and tex or nil
	end
	return name, icon, quality or 1, nil, false
end

-- Searching ---------------------------------------------------------------------------------------------------------

A.found = {} -- what the last search found, in the order the auction house sorts it (cheapest first unless asked)
-- The search asked for: { text, exact, minLevel, maxLevel, usable, quality, category, sort, reverse, at, done, more }.
-- done once answered, more when the game has more.
A.search = nil
A.shopNote = nil -- why a search or a purchase did not happen, for the Shopping page

local held -- a search waiting for the auction house to take questions

--- The searches kept for the Shopping page, newest first.
function A.Recent()
	if not ns.db then
		return {}
	end
	ns.db.ahSearches = ns.db.ahSearches or {}
	return ns.db.ahSearches
end

local function remember(text)
	local list = A.Recent()
	local lower = text:lower()
	for i = #list, 1, -1 do
		if type(list[i]) ~= "string" or list[i]:lower() == lower then
			table.remove(list, i)
		end
	end
	table.insert(list, 1, text)
	while #list > RECENT do
		table.remove(list)
	end
end

--- Takes a search off the list.
function A.Forget(text)
	local list = A.Recent()
	for i = #list, 1, -1 do
		if list[i] == text then
			table.remove(list, i)
		end
	end
end

-- The game's filter of each rarity, poor (0) to legendary (5); artifacts go with the legendary.
local QUALITY_FILTERS = { [0] = "PoorQuality", "CommonQuality", "UncommonQuality", "RareQuality", "EpicQuality", "LegendaryQuality", "ArtifactQuality" }

--- The filters of a search, as the game's own search sends them: every rarity unless one was unticked
--- (s.quality[rarity] == false), usable only, the exact name, and the one a category brings with it.
local function filters(s)
	local F = Enum and Enum.AuctionHouseFilter
	local out = {}
	if not F then
		return out
	end
	for q = 0, 6 do
		local name = QUALITY_FILTERS[q]
		local unticked = type(s.quality) == "table" and s.quality[math.min(q, 5)] == false
		if not unticked and F[name] ~= nil then
			out[#out + 1] = F[name]
		end
	end
	if s.usable and F.UsableOnly ~= nil then
		out[#out + 1] = F.UsableOnly
	end
	if s.exact and F.ExactMatch ~= nil then
		out[#out + 1] = F.ExactMatch
	end
	local implicit = type(s.category) == "table" and s.category.implicitFilter
	if implicit ~= nil and implicit ~= false then
		out[#out + 1] = implicit
	end
	return out
end

--- The order asked of the auction house: by price, or by name, the other one second.
local function sortsOf(s)
	local order = Enum and Enum.AuctionHouseSortOrder
	local out = {}
	if not order then
		return out
	end
	local first, second = order.Price, order.Name
	if s.sort == "name" then
		first, second = order.Name, order.Price
	end
	if first ~= nil then
		out[#out + 1] = { sortOrder = first, reverseSort = s.reverse and true or false }
	end
	if second ~= nil then
		out[#out + 1] = { sortOrder = second, reverseSort = false }
	end
	return out
end

--- The game's own auction categories as lines for a list, the way its window shows them: the top ones, and under the
--- one picked (or the one that holds the pick) its own. Each line: { name, depth, node, picked, kids }.
function A.Categories(picked)
	local out = {}
	local top = _G.AuctionCategories
	if type(top) ~= "table" then
		return out
	end
	local function holds(node)
		local at = picked
		while type(at) == "table" do
			if at == node then
				return true
			end
			at = at.parent
		end
		return false
	end
	local function add(list, depth)
		for _, node in ipairs(list) do
			-- the game's token has a page of its own, not a search
			if type(node) == "table" and type(node.name) == "string" and node.name ~= "" and not (type(node.flags) == "table" and node.flags.WOW_TOKEN_FLAG) then
				local kids = type(node.subCategories) == "table" and #node.subCategories > 0
				out[#out + 1] = { name = node.name, depth = depth, node = node, picked = node == picked, kids = kids }
				if kids and depth < 2 and holds(node) then
					add(node.subCategories, depth + 1)
				end
			end
		end
	end
	add(top, 0)
	return out
end

local function sendSearch()
	if not (held and AH and AH.SendBrowseQuery) or not ready() then
		return
	end
	local s = held
	held = nil
	local classes = type(s.category) == "table" and type(s.category.filters) == "table" and s.category.filters or {}
	local ok = pcall(AH.SendBrowseQuery, { searchString = s.text, sorts = sortsOf(s), minLevel = s.minLevel, maxLevel = s.maxLevel, filters = filters(s), itemClassFilters = classes })
	if not ok then
		A.search = nil
		A.shopNote = "The auction house did not take the search."
		ns.Send("AUCTION_FOUND")
		return
	end
	C_Timer.After(ANSWER, function()
		if A.search == s and not s.done then
			s.done = true
			A.shopNote = "The auction house did not answer: search again in a moment."
			ns.Send("AUCTION_FOUND")
		end
	end)
end

--- Searches the auction house, from Enter or a click. o: { exact, minLevel, maxLevel, usable, quality = { [rarity] =
--- false for one unticked }, category = one of the game's own, sort = "price" or "name", reverse } (or true for an
--- exact name alone). A name is not needed once a category is picked. False and why when it cannot.
function A.Browse(text, o)
	text = strtrim and strtrim(text or "") or (text or "")
	if type(o) ~= "table" then
		o = { exact = o and true or false }
	end
	if not (AH and AH.SendBrowseQuery and AH.GetBrowseResults) then
		return false, "This client has no search by name."
	end
	local category = type(o.category) == "table" and o.category or nil
	if text == "" and not category then
		return false, "Type a name, or pick a category."
	end
	local function level(v)
		v = tonumber(v)
		return v and v > 0 and math.floor(v) or nil
	end
	local lo, hi = level(o.minLevel), level(o.maxLevel)
	if lo and hi and hi < lo then
		lo, hi = hi, lo
	end
	A.found = {}
	A.shopNote = nil
	A.search = {
		text = text,
		exact = o.exact and text ~= "" or false,
		minLevel = lo,
		maxLevel = hi,
		usable = o.usable and true or false,
		quality = type(o.quality) == "table" and o.quality or nil,
		category = category,
		sort = o.sort == "name" and "name" or "price",
		reverse = o.reverse and true or false,
		at = GetTime(),
	}
	held = A.search
	if text ~= "" then
		remember(text)
	end
	sendSearch()
	ns.Send("AUCTION_FOUND")
	return true
end

-- The auction house's answer, as rows for the page.
local function readFound()
	local s = A.search
	if not (s and AH and AH.GetBrowseResults) then
		return
	end
	local ok, results = pcall(AH.GetBrowseResults)
	if not ok or type(results) ~= "table" then
		return
	end
	local out, unnamed = {}, 0
	for _, r in ipairs(results) do
		local key = r.itemKey
		if type(key) == "table" and plain(key.itemID) and key.itemID and (plain(key.battlePetSpeciesID) and key.battlePetSpeciesID or 0) == 0 then
			local name, icon, quality, commodity, loaded = keyInfo(key)
			if not loaded then
				unnamed = unnamed + 1
			end
			out[#out + 1] = {
				key = key,
				id = key.itemID,
				name = name,
				icon = icon,
				quality = quality,
				commodity = commodity,
				loaded = loaded,
				level = plain(key.itemLevel) and key.itemLevel or 0,
				min = plain(r.minPrice) and r.minPrice or nil,
				quantity = plain(r.totalQuantity) and r.totalQuantity or 0,
				mine = r.containsOwnerItem == true,
			}
		end
	end
	A.found = out
	s.done = true
	s.unnamed = unnamed
	local okFull, full = try(AH.HasFullBrowseResults)
	s.more = okFull and full == false
	ns.Send("AUCTION_FOUND")
end

on("AUCTION_HOUSE_BROWSE_RESULTS_UPDATED", readFound)
on("AUCTION_HOUSE_BROWSE_RESULTS_ADDED", readFound)
on("AUCTION_HOUSE_BROWSE_FAILURE", function()
	if A.search and not A.search.done then
		A.search.done = true
		A.shopNote = "The auction house refused the search: try again in a moment."
		ns.Send("AUCTION_FOUND")
	end
end)

-- Names arrive after the lists: one more reading of each, a moment after the last of them.
local readOwned
local naming = false
local function unnamed()
	local s = A.search
	if s and s.done and (s.unnamed or 0) > 0 then
		return true
	end
	for _, row in ipairs(A.mine or {}) do
		if row.loaded == false then
			return true
		end
	end
	return false
end

on("ITEM_KEY_ITEM_INFO_RECEIVED", function()
	if naming or not unnamed() then
		return
	end
	naming = true
	C_Timer.After(0.3, function()
		naming = false
		local s = A.search
		if s and s.done and (s.unnamed or 0) > 0 then
			readFound()
		end
		for _, row in ipairs(A.mine or {}) do
			if row.loaded == false then
				readOwned()
				break
			end
		end
	end)
end)

--- Asks for the next part of a long list, from a click.
function A.More()
	if A.search and A.search.more and AH and AH.RequestMoreBrowseResults and ready() then
		return (pcall(AH.RequestMoreBrowseResults))
	end
	return false
end

-- Buying -----------------------------------------------------------------------------------------------------------

local quote -- a commodity purchase the game is pricing or has priced: { id, quantity, unit, total, at }
local bought -- the purchase sent, until the game answers: { id, commodity }

--- What quantity of the cheapest auctions in rows costs (auctions of yours left out), and how many there are.
function A.Cost(rows, quantity)
	local left, total, there = quantity or 0, 0, 0
	for _, r in ipairs(rows or {}) do
		if r.unit and not r.mine then
			local q = r.quantity or 1
			there = there + q
			if left > 0 then
				local take = math.min(left, q)
				total = total + take * r.unit
				left = left - take
			end
		end
	end
	return math.floor(total + 0.5), there
end

--- The purchase being priced: nil, or { id, quantity, unit, total } with total once the game has said its price.
function A.Quote()
	return quote
end

--- Forgets the purchase being priced, and tells the game so.
function A.DropQuote()
	if quote then
		quote = nil
		try(AH and AH.CancelCommoditiesPurchase)
	end
end

--- Asks the game what quantity of a commodity costs right now, from a click. "AUCTION_QUOTE" says when A.Quote() has
--- the total. False and why when it cannot.
function A.AskQuote(id, quantity)
	if not (AH and AH.StartCommoditiesPurchase and AH.ConfirmCommoditiesPurchase) then
		return false, "This client cannot buy from here: use the game's Buy tab."
	end
	quantity = math.floor(tonumber(quantity) or 0)
	if not (id and quantity > 0) then
		return false, "Pick a quantity first."
	end
	A.DropQuote()
	local ok = pcall(AH.StartCommoditiesPurchase, id, quantity)
	if not ok then
		return false, "The auction house did not take the question."
	end
	quote = { id = id, quantity = quantity, at = GetTime() }
	local mine = quote
	C_Timer.After(ANSWER, function()
		if quote == mine and not quote.total then
			A.DropQuote()
			A.shopNote = "The auction house gave no price: try again."
			ns.Send("AUCTION_QUOTE")
		end
	end)
	return true
end

on("COMMODITY_PRICE_UPDATED", function(unit, total)
	if quote and plain(total) and type(total) == "number" then
		quote.unit, quote.total = plain(unit) and unit or nil, total
		ns.Send("AUCTION_QUOTE")
	end
end)

on("COMMODITY_PRICE_UNAVAILABLE", function()
	if quote then
		quote = nil
		A.shopNote = "Not enough of it is on sale any more."
		ns.Send("AUCTION_QUOTE")
	end
end)

--- Buys the commodity at the price the game quoted. Must run from a click. False and why when it cannot.
function A.BuyQuote()
	local q = quote
	if not (q and q.total and AH and AH.ConfirmCommoditiesPurchase) then
		return false, "Ask for the price first."
	end
	if q.total > money() then
		return false, "You do not have that much gold."
	end
	local ok = pcall(AH.ConfirmCommoditiesPurchase, q.id, q.quantity)
	quote = nil
	if not ok then
		return false, "The auction house did not take the purchase."
	end
	bought = { id = q.id, commodity = true }
	return true
end

--- Buys one auction (a row of A.rows) at its buyout. Must run from a click. False and why when it cannot.
function A.BuyRow(row)
	if not (AH and AH.PlaceBid) then
		return false, "This client cannot buy from here: use the game's Buy tab."
	end
	if not (row and row.id and row.buyout and row.buyout > 0) then
		return false, "That auction has no buyout."
	end
	if row.mine then
		return false, "That auction is yours."
	end
	if row.buyout > money() then
		return false, "You do not have that much gold."
	end
	local ok = pcall(AH.PlaceBid, row.id, row.buyout)
	if not ok then
		return false, "The auction house did not take the purchase."
	end
	bought = { id = (A.Looked()), commodity = false }
	return true
end

local function purchased(okay)
	if not bought then
		return
	end
	bought = nil
	ns.Send("AUCTION_BOUGHT", okay)
end

on("COMMODITY_PURCHASE_SUCCEEDED", function()
	purchased(true)
end)
on("COMMODITY_PURCHASE_FAILED", function()
	purchased(false)
end)
on("AUCTION_HOUSE_PURCHASE_COMPLETED", function()
	purchased(true)
end)
-- The game's own buyout dialog waits for the same two words: bought, or an error of the auction house's.
on("AUCTION_HOUSE_SHOW_ERROR", function()
	purchased(false)
end)

-- Your auctions ----------------------------------------------------------------------------------------------------

A.mine = {} -- your auctions: { id, key, k, itemID, name, icon, quality, commodity, loaded, link, quantity, unit, buyout, bid, left, sold, bidder, cancelling }
A.mineAt = nil -- GetTime() of the auction house's last answer about them
A.market = {} -- keyOf(item key) -> the lowest price per unit that is not yours, or false when nobody else sells it
A.cancelNote = nil -- why a cancellation did not happen, for the Cancelling page

local owned -- GetTime() of the question, while waiting for the answer
local check -- the prices being checked: { queue = { { key, k, id, commodity } }, i, n, asked }

--- Asks the auction house for your auctions, from a click or as the Cancelling page opens. "AUCTION_MINE" says when
--- they are in A.mine. False and why when it cannot.
function A.Owned()
	if not (AH and AH.QueryOwnedAuctions and AH.GetNumOwnedAuctions and AH.GetOwnedAuctionInfo) then
		return false, "This client does not list your auctions here: use the game's Auctions tab."
	end
	if owned and GetTime() - owned < ANSWER then
		return true
	end
	-- The game's own sorts for this list: by name, then by price.
	local sorts = {}
	local order = Enum and Enum.AuctionHouseSortOrder
	if order and order.Name ~= nil then
		sorts[#sorts + 1] = { sortOrder = order.Name, reverseSort = false }
	end
	for _, sort in ipairs(priceSorts()) do
		sorts[#sorts + 1] = sort
	end
	local ok = pcall(AH.QueryOwnedAuctions, sorts)
	if not ok then
		return false, "The auction house did not take the question."
	end
	owned = GetTime()
	return true
end

function readOwned()
	if not (AH and AH.GetNumOwnedAuctions and AH.GetOwnedAuctionInfo) then
		return
	end
	local okN, n = pcall(AH.GetNumOwnedAuctions)
	if not okN or not plain(n) or type(n) ~= "number" then
		return
	end
	local SOLD = Enum and Enum.AuctionStatus and Enum.AuctionStatus.Sold or 1
	local out = {}
	for i = 1, n do
		local ok, r = pcall(AH.GetOwnedAuctionInfo, i)
		if ok and type(r) == "table" and plain(r.auctionID) and type(r.itemKey) == "table" and plain(r.itemKey.itemID) then
			local name, icon, quality, commodity, loaded = keyInfo(r.itemKey)
			local q = plain(r.quantity) and r.quantity > 0 and r.quantity or 1
			local buyout = plain(r.buyoutAmount) and r.buyoutAmount or nil
			local k = keyOf(r.itemKey)
			-- The price per unit: the game gives it per unit for a commodity and per item for anything else. "Check
			-- prices" reads your own prices off the market's list and settles it where that differs.
			local unit = buyout and buyout > 0 and buyout or nil
			out[#out + 1] = {
				id = r.auctionID,
				key = r.itemKey,
				k = k,
				itemID = r.itemKey.itemID,
				name = name or ("Item " .. r.itemKey.itemID),
				icon = icon,
				quality = quality,
				commodity = commodity,
				loaded = loaded,
				link = plain(r.itemLink) and r.itemLink or nil,
				quantity = q,
				buyout = buyout,
				unit = unit,
				bid = plain(r.bidAmount) and r.bidAmount or nil,
				left = plain(r.timeLeftSeconds) and r.timeLeftSeconds or nil,
				sold = plain(r.status) and r.status == SOLD or false,
				bidder = plain(r.bidder) and r.bidder or nil,
			}
		end
	end
	table.sort(out, function(a, b)
		if a.sold ~= b.sold then
			return not a.sold
		end
		if a.name ~= b.name then
			return a.name < b.name
		end
		if (a.unit or 0) ~= (b.unit or 0) then
			return (a.unit or 0) < (b.unit or 0)
		end
		return a.id < b.id
	end)
	A.mine = out
	A.mineAt = GetTime()
	owned = nil
	ns.Send("AUCTION_MINE")
end

on("OWNED_AUCTIONS_UPDATED", readOwned)

--- An auction of yours against the market: "sold", "bid" (somebody bid: the game no longer lets you cancel it),
--- "undercut" with the lower price, "lowest" (nobody sells it for less), "alone" (nobody else sells it), or nil when
--- its price has not been checked.
function A.Standing(row)
	if not row then
		return nil
	end
	if row.sold then
		return "sold"
	end
	if row.bidder or (row.bid and row.bid > 0 and not row.buyout) then
		return "bid"
	end
	local other = row.k and A.market[row.k]
	if other == nil or not row.unit then
		return nil
	end
	if other == false then
		return "alone"
	end
	if other < row.unit then
		return "undercut", other
	end
	return "lowest", other
end

--- How many of your auctions somebody has undercut, and the first of them that is not being cancelled.
function A.Undercut()
	local n, first = 0, nil
	for _, row in ipairs(A.mine) do
		if not row.cancelling and A.Standing(row) == "undercut" then
			n = n + 1
			first = first or row
		end
	end
	return n, first
end

--- Whether prices are being checked, how many things are done and how many there are.
function A.Checking()
	return check ~= nil, check and (check.i - 1) or 0, check and check.n or 0
end

local function pump()
	local c = check
	if not c then
		return
	end
	if c.asked then
		if GetTime() - c.asked < ANSWER then
			return -- waiting for the answer
		end
		c.i, c.asked = c.i + 1, nil -- no answer: the next thing
	end
	local item = c.queue[c.i]
	if not item then
		check = nil
		ns.Send("AUCTION_MINE")
		return
	end
	if not ready() then
		return -- AUCTION_HOUSE_THROTTLED_SYSTEM_READY, or the timer below, comes back here
	end
	-- As the game's Auctions page asks about one of your auctions: your own listed apart, no sort for a commodity,
	-- buyout then bid for anything else. A thing the game has not named yet is asked about without a sort.
	if item.commodity == nil then
		local _, _, _, commodity, loaded = keyInfo(item.key)
		if loaded then
			item.commodity = commodity and true or false
		end
	end
	local ok = pcall(AH.SendSearchQuery, item.key, A.Sorts(item.commodity ~= false), true)
	if not ok then
		c.i = c.i + 1
		return pump()
	end
	c.asked = GetTime()
	ns.Send("AUCTION_MINE")
end

-- While prices are checked, a look every second: an answer that never comes must not stop the rest.
local function watch()
	if not check then
		return
	end
	pump()
	C_Timer.After(1, watch)
end

--- Asks the auction house what each thing you have on sale goes for, one question per thing, from a click.
function A.CheckPrices()
	if not (AH and AH.SendSearchQuery) then
		return false, "This client has no price search."
	end
	if check then
		return true
	end
	local seen, queue = {}, {}
	for _, row in ipairs(A.mine) do
		if row.k and row.unit and not row.sold and not seen[row.k] then
			seen[row.k] = true
			queue[#queue + 1] = { key = row.key, k = row.k, id = row.itemID, commodity = row.commodity }
		end
	end
	if #queue == 0 then
		return false, "Nothing of yours to check."
	end
	check = { queue = queue, i = 1, n = #queue }
	watch()
	return true
end

local function answered(k, other)
	local c = check
	local item = c and c.queue[c.i]
	if not (item and c.asked and item.k == k) then
		return
	end
	A.market[k] = other or false
	c.i, c.asked = c.i + 1, nil
	pump()
end

on("AUCTION_HOUSE_THROTTLED_SYSTEM_READY", function()
	sendSearch()
	pump()
end)

on("COMMODITY_SEARCH_RESULTS_UPDATED", function(id)
	local c = check
	local item = c and c.queue[c.i]
	if not (item and c.asked and plain(id) and id == item.id and AH.GetNumCommoditySearchResults) then
		return
	end
	local other, mine = nil, {}
	local okN, n = pcall(AH.GetNumCommoditySearchResults, id)
	for i = 1, okN and plain(n) and n or 0 do
		local ok, r = pcall(AH.GetCommoditySearchResultInfo, id, i)
		if ok and type(r) == "table" and plain(r.unitPrice) then
			if r.containsOwnerItem or (plain(r.numOwnerItems) and r.numOwnerItems or 0) > 0 then
				mine[r.unitPrice] = true
			elseif not other or r.unitPrice < other then
				other = r.unitPrice
			end
		end
	end
	-- Your own prices as the market lists them settle what each of your auctions asks per unit.
	for _, row in ipairs(A.mine) do
		if row.k == item.k and row.buyout and row.buyout > 0 then
			if mine[row.buyout] then
				row.unit = row.buyout
			elseif mine[row.buyout / row.quantity] then
				row.unit = row.buyout / row.quantity
			end
		end
	end
	answered(item.k, other)
end)

on("ITEM_SEARCH_RESULTS_UPDATED", function(key)
	local c = check
	local item = c and c.queue[c.i]
	if not (item and c.asked and type(key) == "table" and plain(key.itemID) and key.itemID == item.id and AH.GetNumItemSearchResults) then
		return
	end
	-- The cheapest buyout that is not yours under a key, and how many auctions the game lists under it.
	local function cheapest(under)
		local other
		local okN, n = pcall(AH.GetNumItemSearchResults, under)
		n = okN and plain(n) and type(n) == "number" and n or 0
		for i = 1, n do
			local ok, r = pcall(AH.GetItemSearchResultInfo, under, i)
			if ok and type(r) == "table" and not r.containsOwnerItem and plain(r.buyoutAmount) and r.buyoutAmount and r.buyoutAmount > 0 then
				local unit = r.buyoutAmount -- one item's price: quantity counts identical auctions
				if not other or unit < other then
					other = unit
				end
			end
		end
		return other, n
	end
	-- Read under the key that was asked with; under the key the answer names, should the game have filed it there.
	local other, n = cheapest(item.key)
	if n == 0 and keyOf(key) ~= item.k then
		other = cheapest(key)
	end
	answered(item.k, other)
end)

--- Cancels one of your auctions (a row of A.mine). Must run from a click. False and why when it cannot.
function A.Cancel(row)
	if not (AH and AH.CancelAuction) then
		return false, "This client cannot cancel from here: use the game's Auctions tab."
	end
	if not (row and row.id) or row.sold then
		return false, "That auction is over."
	end
	if row.cancelling then
		return true
	end
	local okCan, can = try(AH.CanCancelAuction, row.id)
	if okCan and can == false then
		return false, "The game does not let you cancel that one: somebody bid on it."
	end
	local okCost, cost = try(AH.GetCancelCost, row.id)
	if okCost and plain(cost) and type(cost) == "number" and cost > money() then
		return false, "Cancelling it costs " .. ns.Money(cost) .. ", more than you have."
	end
	local ok = pcall(AH.CancelAuction, row.id)
	if not ok then
		return false, "The auction house did not take the cancellation."
	end
	row.cancelling = GetTime()
	-- Should the game say nothing, the row can be clicked again.
	C_Timer.After(ANSWER, function()
		if row.cancelling then
			row.cancelling = nil
			ns.Send("AUCTION_MINE")
		end
	end)
	return true
end

on("AUCTION_CANCELED", function(id)
	if not plain(id) then
		return
	end
	for i, row in ipairs(A.mine) do
		if row.id == id then
			row.cancelling = nil
			table.remove(A.mine, i)
			break
		end
	end
	ns.Send("AUCTION_MINE")
end)

on("AUCTION_HOUSE_CLOSED", function()
	held, bought, check, owned = nil, nil, nil, nil
	if quote then
		quote = nil
	end
	A.search = nil
	A.found = {}
	A.shopNote, A.cancelNote = nil, nil
	for _, row in ipairs(A.mine) do
		row.cancelling = nil
	end
end)
