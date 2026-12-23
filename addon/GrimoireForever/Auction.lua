-- The auction house: what things sell for there. A full scan reads every auction at once (the game allows one every
-- 15 minutes, for the whole account) and keeps each item's lowest price per unit, for this realm and faction; every item
-- Grimoire's auction tabs look up (UI/AuctionSell.lua, UI/AuctionShop.lua), and every price the game's own Buy tab shows
-- you, refreshes it. Item tooltips show the price (Tooltip.lua).
-- Also here: the things in your bags the auction house takes, and posting them, for the selling tab. Searching by name,
-- buying and cancelling are in AuctionBuy.lua.
--
-- Within the game's rules, as Blizzard's own auction window works: a full scan or a search goes out only when you click
-- (one search more after each post or purchase, to show what changed), the game's limits on both are kept, and each
-- auction is posted by a click of yours (the game posts nothing without one).
local _, ns = ...

local A = {}
ns.Auction = A

local AH = C_AuctionHouse
local CHUNK = 2000 -- auctions read per frame during a scan, so the game does not stall
A.SCAN_EVERY = 15 * 60 -- the game's limit between two full scans, for the whole account
local SCAN_ANSWER = 300 -- seconds to wait for the auction house to answer a full scan: a big one takes minutes

local function plain(v)
	return v ~= nil and not (issecretvalue and issecretvalue(v))
end

--- Whether this auction house takes prices in copper; when not, prices are whole silver.
function A.CopperOK()
	if AH and AH.SupportsCopperValues then
		return AH.SupportsCopperValues() == true
	end
	return true
end

--- A price the auction house takes: whole silver (at least one) where it wants that.
function A.Fit(copper)
	copper = math.floor((copper or 0) + 0.5)
	if A.CopperOK() then
		return math.max(1, copper)
	end
	return math.max(100, math.floor(copper / 100) * 100)
end

-- Prices ---------------------------------------------------------------------------------------------------------

--- This realm and faction's prices: { p = { [item id] = copper per unit }, full = time of the last full scan, n =
--- auctions it read }.
function A.Book()
	if not ns.db then
		return nil
	end
	ns.db.ah = ns.db.ah or {}
	local realm = GetRealmName and GetRealmName() or "?"
	local faction = UnitFactionGroup and UnitFactionGroup("player") or ""
	local key = realm .. "-" .. (plain(faction) and faction or "")
	ns.db.ah[key] = ns.db.ah[key] or { p = {} }
	return ns.db.ah[key]
end

--- An item's lowest price per unit at the last look, in copper, or nil.
function A.Price(id)
	local b = A.Book()
	return b and id and b.p[id] or nil
end

function A.SetPrice(id, copper)
	local b = A.Book()
	if b and id and copper and copper > 0 then
		b.p[id] = math.floor(copper + 0.5)
	end
end

-- Full scan --------------------------------------------------------------------------------------------------------
--
-- A click asks the game for every auction (C_AuctionHouse.ReplicateItems); the game says when it has the list
-- (REPLICATE_ITEM_LIST_UPDATE), and the list is then read a piece per frame. The answer takes the game as long as its
-- auction house is big: 37 seconds for 300,000 auctions on December 15, 2026, and six days later a scan had no answer
-- after a minute. So a scan waits five minutes for it; and a list that comes when no scan is waiting (the answer to one
-- given up on, or asked for before a reload, or by another add-on) is read all the same: no answer of the game's is
-- thrown away. An event with an empty list is no answer: the scan goes on waiting.

local scan -- the scan under way: { mins = { [id] = lowest unit price }, n = auctions to read (once the game has them), i = next index, read, at = GetTime() when it was asked for (nil: nobody asked) }
local lastRead -- the list last read to its end, { n, at }: the game saying it again is not a new list
A.note = nil -- why the last full scan did not happen, for the selling tab
A.unanswered = nil -- time() at which the last scan asked for was given up on, until an answer comes or a new one is asked

--- Seconds before the next full scan is allowed (0: now). The game counts for the whole account.
function A.ScanWait()
	if scan then
		return A.SCAN_EVERY
	end
	local last = ns.db and ns.db.ahScanAt
	return last and math.max(0, last + A.SCAN_EVERY - time()) or 0
end

--- Whether a scan is under way; how many auctions it has read, of how many; and, while the game has not answered yet,
--- how many seconds it has been asked for.
function A.Scanning()
	return scan ~= nil, scan and scan.n and scan.i or 0, scan and scan.n or 0, scan and scan.at and not scan.n and (GetTime() - scan.at) or nil
end

-- How many auctions the game's list holds right now.
local function listed()
	local ok, n = pcall(AH.GetNumReplicateItems)
	return ok and plain(n) and type(n) == "number" and n > 0 and n or 0
end

--- Starts a full scan, from a click; false and why when it cannot.
function A.Scan()
	if not (AH and AH.ReplicateItems and AH.GetNumReplicateItems and AH.GetReplicateItemInfo) then
		return false, "This client has no full scan."
	end
	if scan then
		return false, "A scan is running."
	end
	local wait = A.ScanWait()
	if wait > 0 then
		return false, "The game allows a full scan every 15 minutes: the next in " .. math.ceil(wait / 60) .. " min."
	end
	scan = { mins = {}, i = 0, read = 0, at = GetTime() }
	A.note, A.unanswered = nil, nil
	if ns.db then
		ns.db.ahScanAt = time()
	end
	AH.ReplicateItems()
	local mine = scan
	C_Timer.After(SCAN_ANSWER, function()
		if scan == mine and not scan.n then
			-- The game says nothing when its limit is not over: a scan on another character, or by another add-on,
			-- counts too. Should its answer still come, it is read (see the event below).
			scan = nil
			A.unanswered = time()
			A.note = "The auction house did not answer in " .. math.floor(SCAN_ANSWER / 60) .. " minutes. A full scan in the last 15 minutes, on any character of the account, holds the next one back."
			ns.Send("AUCTION")
		end
	end)
	ns.Send("AUCTION")
	return true
end

-- whole: every auction of the list was read. Prices read are kept either way; only a whole scan dates the prices.
local function finish(whole)
	local b = A.Book()
	if b and scan then
		for id, unit in pairs(scan.mins) do
			b.p[id] = math.floor(unit + 0.5)
		end
		if whole then
			b.full, b.n = time(), scan.read
			lastRead = { n = scan.n, at = GetTime() }
			A.note = nil
		else
			A.note = "The game took its list of auctions back before all of it was read: the prices read are kept."
		end
	end
	scan = nil
	ns.Send("AUCTION")
end

ns.On("REPLICATE_ITEM_LIST_UPDATE", function()
	if not (AH and AH.GetNumReplicateItems and AH.GetReplicateItemInfo) then
		return
	end
	local n = listed()
	if scan then
		-- the list a scan waits for, or more of the one being read
		if n > 0 then
			scan.n = math.max(scan.n or 0, n)
		end
		return
	end
	-- A list no scan is waiting for. It is read, unless it is the list just read, said once more.
	if n > 0 and not (lastRead and lastRead.n == n and GetTime() - lastRead.at < A.SCAN_EVERY) then
		scan = { mins = {}, i = 0, read = 0, n = n }
		A.note, A.unanswered = nil, nil
		ns.Send("AUCTION")
	end
end)

-- The auctions are read a chunk per frame; the game numbers them from 0 to n - 1.
local reader = CreateFrame("Frame")
reader:SetScript("OnUpdate", function()
	if not (scan and scan.n) then
		return
	end
	if scan.i > 0 and listed() < scan.n then
		-- the list is shorter than it was when counted: the game has taken it back, or put another in its place
		finish(false)
		return
	end
	local last = math.min(scan.n - 1, scan.i + CHUNK - 1)
	for i = scan.i, last do
		local _, _, count, _, _, _, _, _, _, buyout, _, _, _, _, _, _, id = AH.GetReplicateItemInfo(i)
		if plain(id) and id and plain(buyout) and buyout and buyout > 0 and plain(count) and count and count > 0 then
			local unit = buyout / count
			if not scan.mins[id] or unit < scan.mins[id] then
				scan.mins[id] = unit
			end
			scan.read = scan.read + 1
		end
	end
	scan.i = last + 1
	if scan.i >= scan.n then
		-- more of the list may have come while this much was read
		scan.n = math.max(scan.n, listed())
		if scan.i >= scan.n then
			finish(true)
		end
	elseif scan.i % (CHUNK * 5) < CHUNK then
		ns.Send("AUCTION")
	end
end)

-- One item's auctions -----------------------------------------------------------------------------------------------
--
-- Asked the way the game's own pages ask (Blizzard's auction window, its QueryItem):
--   a commodity: the plain search with no sort (its list comes by price); the answer names the item's id;
--   a weapon or a piece of armour to sell: the game's selling question, which lists every item level and suffix of it
--     at once and wants the key without level and suffix; the answer is read under that key;
--   anything else: the plain search with its own key, sorted by buyout then bid.

local current -- the item looked up: { id, key, commodity, byID, own, buy, level, anyLevel, done }
local waiting -- a look-up held back until the game takes questions again
A.rows = {} -- its auctions, cheapest first: { unit, quantity, mine, bid, buyout, level, other }
A.lookNote = nil -- why the last look-up shows no auction, when it is not simply that none is on sale

local ANSWER = 8 -- seconds to wait for the auction house to answer one look-up

local function sameKey(a, b)
	return a and b and a.itemID == b.itemID and (a.itemLevel or 0) == (b.itemLevel or 0) and (a.itemSuffix or 0) == (b.itemSuffix or 0) and (a.battlePetSpeciesID or 0) == (b.battlePetSpeciesID or 0)
end

-- The sorts the game's own pages send with these questions: none for a commodity, buyout then bid for the rest.
local function sorts(commodity)
	local order = Enum and Enum.AuctionHouseSortOrder
	local out = {}
	if not commodity and order then
		if order.Buyout ~= nil then
			out[#out + 1] = { sortOrder = order.Buyout, reverseSort = false }
		end
		if order.Bid ~= nil then
			out[#out + 1] = { sortOrder = order.Bid, reverseSort = false }
		end
	end
	return out
end
A.Sorts = sorts

-- The lowest price per unit among rows, or nil. For the price to ask (counted), auctions of another item level than
-- the thing being sold are left out, as the game's own selling page leaves them out.
local function lowest(rows, counted)
	local low
	for _, r in ipairs(rows) do
		if r.unit and r.unit > 0 and not (counted and r.other) and (not low or r.unit < low) then
			low = r.unit
		end
	end
	return low
end

local function commodityRows(id)
	local rows = {}
	local okN, n = pcall(AH.GetNumCommoditySearchResults, id)
	for i = 1, okN and plain(n) and type(n) == "number" and n or 0 do
		local ok, r = pcall(AH.GetCommoditySearchResultInfo, id, i)
		if ok and type(r) == "table" and plain(r.unitPrice) then
			rows[#rows + 1] = { unit = r.unitPrice, quantity = r.quantity or 0, mine = r.containsOwnerItem or (r.numOwnerItems or 0) > 0 }
		end
	end
	return rows
end

local function itemRows(key)
	local rows = {}
	local okN, n = pcall(AH.GetNumItemSearchResults, key)
	for i = 1, okN and plain(n) and type(n) == "number" and n or 0 do
		local ok, r = pcall(AH.GetItemSearchResultInfo, key, i)
		if ok and type(r) == "table" then
			-- The game's buyout is one item's price already; quantity counts identical auctions listed as one line.
			rows[#rows + 1] = {
				unit = plain(r.buyoutAmount) and r.buyoutAmount and r.buyoutAmount > 0 and r.buyoutAmount or nil,
				buyout = r.buyoutAmount,
				bid = r.bidAmount or r.minBid,
				quantity = r.quantity or 1,
				mine = r.containsOwnerItem,
				level = type(r.itemKey) == "table" and r.itemKey.itemLevel or nil,
				id = plain(r.auctionID) and r.auctionID or nil, -- what a purchase names
				link = plain(r.itemLink) and r.itemLink or nil,
			}
		end
	end
	return rows
end

-- The answer to the look-up in hand: its rows, cheapest first, and the pages are told.
local function settle(rows)
	local q = current
	q.done = true
	A.lookNote = nil
	for _, r in ipairs(rows) do
		-- Gear: an auction of another item level is listed, and does not count for the price to ask.
		r.other = (q.byID and not q.anyLevel and r.level ~= q.level) or nil
	end
	table.sort(rows, function(a, b)
		if a.unit and b.unit and a.unit ~= b.unit then
			return a.unit < b.unit
		end
		return (a.unit and 1 or 0) > (b.unit and 1 or 0)
	end)
	A.rows = rows
	if rows[1] and rows[1].unit then
		A.SetPrice(q.id, rows[1].unit)
	end
	ns.Send("AUCTION_ROWS")
end

-- A look-up that gave nothing: the pages are told why, once, and stop waiting.
local function fail(q, why)
	if q.done or not (waiting == q or current == q) then
		return
	end
	q.done = true
	if waiting == q then
		waiting = nil
	end
	current = q
	A.rows = {}
	A.lookNote = why
	ns.Send("AUCTION_ROWS")
end

local function send()
	local q = waiting
	if not q or not AH then
		return
	end
	if AH.IsThrottledMessageSystemReady and not AH.IsThrottledMessageSystemReady() then
		return -- AUCTION_HOUSE_THROTTLED_SYSTEM_READY sends it
	end
	current, waiting = q, nil
	local ok
	-- With your own auctions among the others, as the game's selling and buying pages ask (its Auctions page alone asks
	-- for them apart, as "Check prices" does in AuctionBuy.lua).
	if q.byID then
		ok = pcall(AH.SendSellSearchQuery, q.key, sorts(false), false)
	else
		ok = pcall(AH.SendSearchQuery, q.key, sorts(q.commodity), false)
	end
	if not ok then
		fail(q, "The auction house did not take the question.")
	end
end

ns.On("AUCTION_HOUSE_THROTTLED_SYSTEM_READY", send)

-- Whether the game holds the whole answer to a look-up (its own pages ask the same before saying "no results").
local function complete(q)
	local fn = q.commodity and AH.HasFullCommoditySearchResults or AH.HasFullItemSearchResults
	if type(fn) ~= "function" then
		return false
	end
	local ok, v = pcall(fn, q.commodity and q.id or q.key)
	return ok and v == true
end

local function read(q)
	return q.commodity and commodityRows(q.id) or itemRows(q.key)
end

-- No page is left waiting: an answer the game holds without having named it is read, a question the game could not
-- take is tried once more, and one that stays unanswered is given up with a word.
local function watch(q)
	local function look(after, last, again)
		C_Timer.After(after, function()
			if q.done or not (waiting == q or current == q) then
				return
			end
			if waiting == q then
				send()
				if last and waiting == q then
					fail(q, "The auction house is busy: pick it again in a moment.")
				end
			elseif complete(q) then
				settle(read(q))
			elseif again and q.byID and q.own then
				-- Gear whose selling question brought nothing: asked once more the plain way, under its own key (the
				-- auctions of its very level and suffix).
				local plainly = { id = q.id, key = q.own, commodity = false }
				q.done = true
				waiting = plainly
				send()
				watch(plainly)
			elseif last then
				local rows = read(q)
				if #rows > 0 then
					settle(rows)
				else
					fail(q, "The auction house did not answer: pick it again in a moment.")
				end
			end
		end)
	end
	look(2)
	look(4, false, true)
	look(ANSWER, true)
end

local getSlots = C_Container and C_Container.GetContainerNumSlots
local getInfo = C_Container and C_Container.GetContainerItemInfo
local COMMODITY = Enum and Enum.ItemCommodityStatus

--- Where an entry is now, its kind (commodity or not), key and item level read again: nil and why when its slot no
--- longer holds it, or the game has not loaded it yet.
local function locate(e)
	if not (e and AH and ItemLocation and getInfo) then
		return nil
	end
	local info = getInfo(e.bag, e.slot)
	if not (info and plain(info.hyperlink) and info.hyperlink == e.link) then
		return nil, "Your bags changed: pick it again."
	end
	local loc = ItemLocation:CreateFromBagAndSlot(e.bag, e.slot)
	local status = AH.GetItemCommodityStatus and AH.GetItemCommodityStatus(loc)
	if COMMODITY and status == COMMODITY.Unknown then
		return nil, "The game is still loading this item: try again in a moment."
	end
	if COMMODITY and status ~= nil then
		e.commodity = status == COMMODITY.Commodity
	end
	if AH.GetItemKeyFromItem then
		e.key = AH.GetItemKeyFromItem(loc) or e.key
	end
	if C_Item and C_Item.GetCurrentItemLevel then
		local ok, level = pcall(C_Item.GetCurrentItemLevel, loc)
		if ok and plain(level) and type(level) == "number" then
			e.level = level
		end
	end
	return loc
end

-- Whether the game counts an item as equipment (a weapon or a piece of armour).
local function equipment(key, id)
	if AH.GetItemKeyInfo then
		local ok, info = pcall(AH.GetItemKeyInfo, key)
		if ok and type(info) == "table" and info.isEquipment ~= nil then
			return info.isEquipment == true
		end
	end
	local instant = C_Item and C_Item.GetItemInfoInstant or GetItemInfoInstant
	local classID = instant and select(6, instant(id))
	return classID == 2 or classID == 4
end

--- Looks up an item's auctions (an entry of A.Sellable()), from a click; "AUCTION_ROWS" says when they are in A.rows,
--- or when there is nothing to wait for any more (A.lookNote then says why). False and why when it cannot ask.
function A.Lookup(entry)
	A.rows = {}
	A.lookNote = nil
	if not (entry and AH and AH.SendSearchQuery) then
		A.lookNote = "This client has no price search."
		return false, A.lookNote
	end
	local _, why = locate(entry)
	if type(entry.key) ~= "table" or not plain(entry.key.itemID) then
		A.lookNote = why or "The game is still loading this item: pick it again in a moment."
		return false, A.lookNote
	end
	local q = { id = entry.id, key = entry.key, commodity = entry.commodity and true or false }
	if not q.commodity and AH.SendSellSearchQuery and equipment(entry.key, entry.id) then
		q.byID = true
		q.own = entry.key
		q.key = { itemID = entry.key.itemID, itemLevel = 0, itemSuffix = 0, battlePetSpeciesID = entry.key.battlePetSpeciesID or 0 }
		-- The price to ask comes from auctions of the item's own level; a green item's from any (the game's rule).
		q.level = entry.level or entry.key.itemLevel
		local green = Enum and Enum.ItemQuality and Enum.ItemQuality.Uncommon or 2
		q.anyLevel = entry.quality == green or not q.level
	end
	waiting = q
	send()
	watch(q)
	return true
end

--- Looks up the auctions of something found by a search (an entry of A.found, AuctionBuy.lua), to buy: from a click.
--- "AUCTION_ROWS" says when they are in A.rows.
function A.LookupKey(entry)
	A.rows = {}
	A.lookNote = nil
	if not (entry and type(entry.key) == "table" and AH and AH.SendSearchQuery) then
		return false
	end
	local q = { id = entry.id, key = entry.key, commodity = entry.commodity and true or false, buy = true }
	waiting = q
	send()
	watch(q)
	return true
end

--- What the rows in A.rows belong to: the item's id and whether it was looked up to buy, or nil.
function A.Looked()
	if current then
		return current.id, current.buy or false
	end
	return nil
end

-- A search's answer: a look-up of Grimoire's pages settles its rows; any other search (the game's Buy tab) only
-- keeps the price for tooltips.
ns.On("COMMODITY_SEARCH_RESULTS_UPDATED", function(id)
	if not (AH and plain(id) and id) then
		return
	end
	-- An answer about the very thing the selling page waits to ask for (the game's own selling page asked first, as
	-- after a right-click in the bags): it serves, and one question is saved.
	if waiting and not waiting.buy and waiting.commodity and waiting.id == id then
		current, waiting = waiting, nil
	end
	local rows = commodityRows(id)
	if current and current.commodity and id == current.id then
		settle(rows)
	else
		A.SetPrice(id, lowest(rows))
	end
end)

-- The game says the answer about a commodity is all there (nothing more comes when none is on sale).
pcall(ns.On, "COMMODITY_SEARCH_RESULTS_RECEIVED", function()
	local q = current
	if AH and q and q.commodity and not q.done and complete(q) then
		settle(commodityRows(q.id))
	end
end)

ns.On("ITEM_SEARCH_RESULTS_UPDATED", function(key)
	if not (AH and type(key) == "table" and plain(key.itemID) and key.itemID) then
		return
	end
	if waiting and not waiting.buy and not waiting.commodity and waiting.id == key.itemID then
		current, waiting = waiting, nil -- the game's own selling page asked first: its answer serves
	end
	local q = current
	-- A selling look-up is answered under the key it was asked with (gear: the one without level and suffix),
	-- whichever key the event names; a look-up to buy, under its very key.
	if q and not q.commodity and q.id == key.itemID and (not q.buy or sameKey(key, q.key)) then
		local rows = itemRows(q.key)
		if #rows == 0 and not sameKey(key, q.key) then
			rows = itemRows(key)
		end
		settle(rows)
	else
		A.SetPrice(key.itemID, lowest(itemRows(key)))
	end
end)

-- The game's Buy tab: the lowest prices it lists as you browse are kept for tooltips too. Nothing more is asked of the
-- auction house: these are the answers to your own searches.
ns.On("AUCTION_HOUSE_BROWSE_RESULTS_UPDATED", function()
	if not (AH and AH.GetBrowseResults) then
		return
	end
	local low = {}
	for _, r in ipairs(AH.GetBrowseResults() or {}) do
		local key, price = r.itemKey, r.minPrice
		if key and plain(key.itemID) and key.itemID and (key.battlePetSpeciesID or 0) == 0 and plain(price) and price and price > 0 then
			if not low[key.itemID] or price < low[key.itemID] then
				low[key.itemID] = price
			end
		end
	end
	for id, price in pairs(low) do
		A.SetPrice(id, price)
	end
end)

--- The price to ask per unit: the lowest price listed right now, exactly, as the game's own selling page fills it in
--- (yours when yours is the lowest; no undercut), else the last price seen for the item. Nil when nothing is known.
function A.Suggest(id, rows)
	local low = lowest(rows or A.rows or {}, true)
	local price = low or A.Price(id)
	return price and A.Fit(price) or nil
end

-- Your bags ---------------------------------------------------------------------------------------------------------

-- The order of the groups in the selling tab: weapons, armour, consumables, trade goods, recipes, gems, reagents,
-- containers, then the rest.
local CLASS_ORDER = { [2] = 1, [4] = 2, [0] = 3, [7] = 4, [9] = 5, [3] = 6, [5] = 7, [1] = 8 }

--- What in your bags the auction house takes: groups { name, items = { { id, link, icon, quality, count, bag, slot,
--- key, commodity } } }, each thing once with its count across your bags (the backpack, the four bags and the reagent
--- bag).
function A.Sellable()
	local byLink, list = {}, {}
	if not (getSlots and getInfo and ItemLocation) then
		return {}
	end
	for bag = 0, ns.LastBag() do
		for slot = 1, getSlots(bag) or 0 do
			local info = getInfo(bag, slot)
			if info and plain(info.itemID) and info.itemID and not info.isBound and plain(info.hyperlink) then
				local loc = ItemLocation:CreateFromBagAndSlot(bag, slot)
				local ok = not (AH and AH.IsSellItemValid) or AH.IsSellItemValid(loc, false)
				if ok then
					local e = byLink[info.hyperlink]
					if e then
						e.count = e.count + (info.stackCount or 1)
					else
						e = { id = info.itemID, link = info.hyperlink, icon = info.iconFileID, quality = info.quality, count = info.stackCount or 1, bag = bag, slot = slot }
						e.key = AH and AH.GetItemKeyFromItem and AH.GetItemKeyFromItem(loc) or (AH and AH.MakeItemKey and AH.MakeItemKey(info.itemID))
						local status = AH and AH.GetItemCommodityStatus and AH.GetItemCommodityStatus(loc)
						e.commodity = COMMODITY and status == COMMODITY.Commodity or false
						byLink[info.hyperlink] = e
						list[#list + 1] = e
					end
				end
			end
		end
	end
	local groups, byClass = {}, {}
	local instant = C_Item and C_Item.GetItemInfoInstant or GetItemInfoInstant
	for _, e in ipairs(list) do
		local _, kind, _, _, _, classID = instant(e.id)
		classID = classID or 15
		local g = byClass[classID]
		if not g then
			g = { name = kind or "Other", class = classID, items = {} }
			byClass[classID] = g
			groups[#groups + 1] = g
		end
		g.items[#g.items + 1] = e
	end
	table.sort(groups, function(a, b)
		local x, y = CLASS_ORDER[a.class] or 99, CLASS_ORDER[b.class] or 99
		if x ~= y then
			return x < y
		end
		return a.name < b.name
	end)
	for _, g in ipairs(groups) do
		table.sort(g.items, function(a, b)
			if (a.quality or 0) ~= (b.quality or 0) then
				return (a.quality or 0) > (b.quality or 0)
			end
			return a.link < b.link
		end)
	end
	return groups
end

--- The entry of A.Sellable() for what a bag slot holds (a right-click in the bags, an item dropped on the selling
--- page), or nil when the auction house does not take it.
function A.EntryAt(bag, slot)
	local info = getInfo and bag and slot and getInfo(bag, slot)
	if not (info and plain(info.hyperlink)) then
		return nil
	end
	for _, g in ipairs(A.Sellable()) do
		for _, e in ipairs(g.items) do
			if e.link == info.hyperlink then
				return e
			end
		end
	end
	return nil
end

-- Posting ----------------------------------------------------------------------------------------------------------

--- The durations the auction house offers, as the game names them.
function A.Durations()
	return { _G.AUCTION_DURATION_ONE or "2 Hours", _G.AUCTION_DURATION_TWO or "8 Hours", _G.AUCTION_DURATION_THREE or "24 Hours" }
end

--- The most of an entry one post takes, as the game counts it.
function A.MaxQuantity(e)
	if not e then
		return 0
	end
	if AH and AH.GetAvailablePostCount and ItemLocation then
		local info = getInfo and getInfo(e.bag, e.slot)
		if info and plain(info.hyperlink) and info.hyperlink == e.link then
			local n = AH.GetAvailablePostCount(ItemLocation:CreateFromBagAndSlot(e.bag, e.slot))
			if plain(n) and n and n > 0 then
				return n
			end
		end
	end
	if e.commodity then
		return e.count
	end
	local info = getInfo and getInfo(e.bag, e.slot)
	return info and info.stackCount or 1
end

--- The deposit for an entry, or nil when the game does not say.
function A.Deposit(e, duration, quantity)
	if not (e and AH and quantity and quantity > 0) then
		return nil
	end
	if e.commodity and AH.CalculateCommodityDeposit then
		return AH.CalculateCommodityDeposit(e.id, duration, quantity)
	elseif not e.commodity and AH.CalculateItemDeposit and ItemLocation then
		local info = getInfo and getInfo(e.bag, e.slot)
		if info and plain(info.hyperlink) and info.hyperlink == e.link then
			return AH.CalculateItemDeposit(ItemLocation:CreateFromBagAndSlot(e.bag, e.slot), duration, quantity)
		end
	end
	return nil
end

local pending -- a post the game wants confirmed (its price is far from the market)
local posting -- GetTime() of a post sent, until the game says what became of it

--- Posts quantity of an entry at unit copper each (an item: unit is each auction's buyout, as in the game's own
--- window). Must run from a click: the game posts nothing otherwise. Returns "posted", or "confirm" when the game asks
--- first (A.Confirm, from a click, posts it), or nil and why not.
function A.Post(e, quantity, unit, duration)
	pending = nil
	if not (AH and quantity and quantity > 0 and unit and unit > 0) then
		return nil
	end
	local loc, why = locate(e)
	if not loc then
		return nil, why
	end
	-- As the game's own Create Auction button: nothing is posted while the auction house takes no question, nor
	-- without the gold for the deposit.
	if AH.IsThrottledMessageSystemReady and not AH.IsThrottledMessageSystemReady() then
		return nil, "The auction house is busy: click again in a moment."
	end
	quantity = math.min(quantity, A.MaxQuantity(e))
	local deposit = A.Deposit(e, duration, quantity)
	local gold = GetMoney and GetMoney()
	if plain(deposit) and type(deposit) == "number" and plain(gold) and type(gold) == "number" and deposit > gold then
		return nil, "You do not have the gold for the deposit."
	end
	unit = A.Fit(unit)
	local post = { commodity = e.commodity, loc = loc, duration = duration, quantity = quantity, unit = unit }
	local ask
	if e.commodity then
		ask = AH.PostCommodity(loc, duration, quantity, unit)
	else
		ask = AH.PostItem(loc, duration, quantity, nil, unit)
	end
	if ask then
		pending = post
		return "confirm"
	end
	posting = GetTime()
	return "posted"
end

--- Whether a post waits for A.Confirm.
function A.Pending()
	return pending ~= nil
end

--- Forgets a post the game asked about.
function A.Drop()
	pending = nil
end

--- Posts the post the game asked about. Must run from a click.
function A.Confirm()
	local p = pending
	pending = nil
	if not (p and AH) then
		return false
	end
	if p.commodity then
		AH.ConfirmPostCommodity(p.loc, p.duration, p.quantity, p.unit)
	else
		AH.ConfirmPostItem(p.loc, p.duration, p.quantity, nil, p.unit)
	end
	posting = GetTime()
	return true
end

ns.On("AUCTION_HOUSE_AUCTION_CREATED", function()
	posting = nil
	ns.Send("AUCTION_POSTED")
end)

-- The game refuses a post with an error of its own (it shows the reason itself): the page stops waiting.
local function refused()
	local at = posting
	posting = nil
	-- Only an error that follows a post closely is about that post.
	if at and GetTime() - at < 10 then
		ns.Send("AUCTION_POST_FAILED")
	end
end
pcall(ns.On, "AUCTION_HOUSE_SHOW_ERROR", refused)
pcall(ns.On, "AUCTION_HOUSE_POST_ERROR", refused)

ns.On("AUCTION_HOUSE_CLOSED", function()
	pending, waiting, current, posting = nil, nil, nil, nil
	-- What a scan read so far still counts.
	if scan and scan.n then
		finish()
	elseif scan then
		scan = nil
	end
end)
