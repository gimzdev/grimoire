#!/usr/bin/env node
// Tests the add-on's auction house parts in a Lua VM (fengari) against the strict fake game (fake/game.lua): the full
// scan and the prices it keeps (Auction.lua), one item's auctions and the price to ask (the lowest listed, exactly),
// the things in your bags the auction house takes, posting and the game's "far from the market" question, the short
// item tooltip (Tooltip.lua), and Grimoire's three pages driven by clicks that must land: Selling
// (UI/AuctionSell.lua), Shopping (AuctionBuy.lua, UI/AuctionShop.lua) and Cancelling (UI/AuctionCancel.lua), with
// their real tabs under a copy of the game's auction window (its own tabs, a page with pieces far above its level and
// a favourite star in a higher layer, its portrait and its money box). The fake auction house keeps the game's rules:
// auctions are numbered from 0, searches wait for the throttle, a price may have to be whole silver, and nothing is
// bought, posted or cancelled but by a call the test can count.
//
// The whole test runs four times: alone (three tabs), beside another add-on's tab in the window's own list (three
// tabs after it), beside Auctionator (one tab, the pages picked inside), and on a client without the game's
// templates and art (the plain fallbacks). DRAW=<folder> writes each page's layout there as JSON, for fake/draw.py.
//
//   node scripts/addon/test-auction.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { boot } from './fake/load.mjs';

const DRAW = process.env.DRAW;
if (DRAW) mkdirSync(DRAW, { recursive: true });

for (const MODE of ['alone', 'neighbour', 'crowded', 'plain']) {
const { run, get, addon } = boot();
run(`CROWDED, PLAIN, NEIGHBOUR = ${MODE === 'crowded'}, ${MODE === 'plain'}, ${MODE === 'neighbour'}`, 'mode');

/* ── The world: a character, bags, the auction house and its window ───────── */

run(String.raw`
-- The character
function UnitName() return "Tester" end
function GetRealmName() return "Realm" end
function UnitClass() return "Warrior", "WARRIOR" end
function UnitLevel() return 60 end
function UnitFactionGroup() return "Alliance" end
MONEY = 123456
function GetMoney() return MONEY end
C_CurrencyInfo = { GetCoinTextureString = function(c) return "$" .. c end }
CVARS = {}
function GetCVar(k) return CVARS[k] end
function SetCVar(k, v) CVARS[k] = tostring(v) end
AUCTION_DURATION_ONE, AUCTION_DURATION_TWO, AUCTION_DURATION_THREE = "2 Hours", "8 Hours", "24 Hours"
NUM_BAG_SLOTS = 4

-- Beside Auctionator, Grimoire shows one button; alone, three.
C_AddOns = { IsAddOnLoaded = function(name) return CROWDED and name == "Auctionator" end }

Enum = {
	ItemCommodityStatus = { Unknown = 0, Item = 1, Commodity = 2 },
	AuctionHouseSortOrder = { Price = 0, Name = 1, Level = 2, Bid = 3, Buyout = 4, TimeRemaining = 5 },
	ItemQuality = { Poor = 0, Common = 1, Uncommon = 2, Rare = 3, Epic = 4 },
	AuctionHouseFilter = { UsableOnly = 2, ExactMatch = 3, PoorQuality = 4, CommonQuality = 5, UncommonQuality = 6, RareQuality = 7, EpicQuality = 8, LegendaryQuality = 9, ArtifactQuality = 10, Runecarving = 13 },
	AuctionStatus = { Active = 0, Sold = 1 },
	TooltipDataType = { Item = 0, Unit = 1 },
	TooltipDataLineType = { SellPrice = 11 },
}
ItemLocation = { CreateFromBagAndSlot = function(_, bag, slot) return { bag = bag, slot = slot } end }

-- Items: the bags, what each is, and what the game says of it.
local function link(id, name) return "|cffffffff|Hitem:" .. id .. "::::::::60:::::|h[" .. name .. "]|h|r" end
LINKS = { [2589] = link(2589, "Linen Cloth"), [2592] = link(2592, "Wool Cloth"), [7000] = link(7000, "Heavy Sword"), [6948] = link(6948, "Hearthstone"), [5000] = link(5000, "Quest Thing"), [2318] = link(2318, "Light Leather") }
NAMES = { [2589] = "Linen Cloth", [2592] = "Wool Cloth", [7000] = "Heavy Sword", [2318] = "Light Leather" }
SELL = { [2589] = 13, [2592] = 33, [7000] = 2500 }
CLASS = { [2589] = { 7, "Trade Goods" }, [2592] = { 7, "Trade Goods" }, [7000] = { 2, "Weapon" }, [2318] = { 7, "Trade Goods" } }
KIND = { [2589] = 2, [2592] = 2, [7000] = 1, [2318] = 2 }
-- Weapons and armour, and the item level and suffix the game puts in the key of the one in the bags.
EQUIP = { [7000] = true, [7001] = true }
LEVEL = { [7000] = 30, [7001] = 40 }
SUFFIX = {}
local function item(id, count, extra) local t = { itemID = id, hyperlink = LINKS[id], iconFileID = "icon" .. id, quality = 1, stackCount = count or 1 } for k, v in pairs(extra or {}) do t[k] = v end return t end
ITEM = item
function FILL()
	BAGS = {
		[0] = { [1] = item(2589, 20), [2] = item(2589, 5), [3] = item(7000, 1, { quality = 3 }), [4] = item(6948, 1, { isBound = true }), [5] = item(5000, 1, { noAH = true }) },
		[1] = { [1] = item(2592, 3) },
	}
end
FILL()
C_Container = {
	GetContainerNumSlots = function(bag) return BAGS[bag] and 16 or 0 end,
	GetContainerItemInfo = function(bag, slot) return BAGS[bag] and BAGS[bag][slot] end,
}
local function nameOf(x) if type(x) == "number" then return NAMES[x] end local id = tonumber(tostring(x):match("item:(%d+)")) return id and NAMES[id], id end
local function info(x) local name, id = nameOf(x) id = id or x return name, LINKS[id], 1, 60, 0, "", "", 20, "", "icon", SELL[id] end
GetItemInfo = info
C_Item = {
	GetItemInfo = info,
	GetItemInfoInstant = function(id) local c = CLASS[id] or { 15, "Miscellaneous" } return id, c[2], nil, nil, nil, c[1] end,
}

-- The auction house. AH logs every call that reaches the server.
--
-- A search is kept as the question asked (ASKED) until SERVE() answers it, by the game's own rules, read off
-- Blizzard's auction window (Blizzard_AuctionHouseFrame.lua, QueryItem; its item and commodity selling pages) and off
-- the game's documentation of these calls:
--   SendSearchQuery about a commodity answers COMMODITY_SEARCH_RESULTS_UPDATED with the item's id; about anything
--     else, ITEM_SEARCH_RESULTS_UPDATED with the very key asked, and lists the auctions of that key alone;
--   SendSellSearchQuery is the selling page's question for equipment: its key must come without item level and
--     suffix, its answer lists every level and suffix of the item under that key, and the game never asks it with
--     your own auctions apart. Asked any other way, nothing comes back;
--   the sorts are the game's: none with a commodity, buyout, bid, level or time left with an item. Another sort:
--     nothing comes back;
--   results are read under the key (or id) the answer was filed under, and nowhere else.
AH = {}
REPL = {} -- the auctions a full scan reads: { count, buyout, item id }
READY, NEEDS, COPPER = true, false, true
BROWSE = {}
COMMODITY_RESULTS, ITEM_RESULTS = {}, {} -- what is on sale, by item id
HELD, HELD_COMMODITY = {}, {} -- the answers the client holds: by key, by id
ASKED = nil
local function slotInfo(loc) return BAGS[loc.bag] and BAGS[loc.bag][loc.slot] end
local function kstr(key) return key.itemID .. ":" .. (key.itemLevel or 0) .. ":" .. (key.itemSuffix or 0) end
local function keycopy(key) return { itemID = key.itemID, itemLevel = key.itemLevel or 0, itemSuffix = key.itemSuffix or 0, battlePetSpeciesID = key.battlePetSpeciesID or 0 } end
local function needKey(fn, key)
	if type(key) ~= "table" or type(key.itemID) ~= "number" then error(fn .. ": bad item key", 3) end
end
local function question(fn, kind, key, sorts, separate)
	needKey(fn, key)
	if type(sorts) ~= "table" then error(fn .. ": sorts must be a table", 3) end
	for _, sort in ipairs(sorts) do
		if type(sort) ~= "table" or type(sort.sortOrder) ~= "number" or type(sort.reverseSort) ~= "boolean" then error(fn .. ": a sort is { sortOrder, reverseSort }", 3) end
	end
	if type(separate) ~= "boolean" then error(fn .. ": separateOwnerItems must be true or false", 3) end
	local copy = {}
	for i, sort in ipairs(sorts) do copy[i] = sort.sortOrder end
	ASKED = { kind = kind, key = keycopy(key), sorts = copy, separate = separate }
	READY = false -- one question at a time: the game takes the next once this one is answered
end
local ITEM_SORTS = { [2] = true, [3] = true, [4] = true, [5] = true } -- level, bid, buyout, time left
-- The rows on sale for an item, each with its full key.
local function onSale(id)
	local rows = {}
	for i, r in ipairs(ITEM_RESULTS[id] or {}) do
		r.itemKey = keycopy({ itemID = id, itemLevel = r.itemKey and r.itemKey.itemLevel or LEVEL[id], itemSuffix = r.itemKey and r.itemKey.itemSuffix })
		rows[i] = r
	end
	return rows
end
--- The auction house answers the question it was last asked. False and why when it has nothing to say to it.
function SERVE()
	local q = ASKED
	ASKED = nil
	if not q then return false, "no question was asked" end
	READY = true
	local ok, why = ANSWER(q)
	if READY then FIRE("AUCTION_HOUSE_THROTTLED_SYSTEM_READY") end -- unless the answer made the add-on ask again
	return ok, why
end
--- The question is lost on its way: the game takes questions again, and no answer comes.
function LOSE()
	ASKED = nil
	READY = true
	FIRE("AUCTION_HOUSE_THROTTLED_SYSTEM_READY")
end
function ANSWER(q)
	local id = q.key.itemID
	local commodity = KIND[id] == 2
	for _, order in ipairs(q.sorts) do
		if commodity or not ITEM_SORTS[order] then return false, "a sort the game does not send with this question" end
	end
	if q.kind == "sell" then
		if commodity or not EQUIP[id] then return false, "the selling question is for equipment" end
		if q.key.itemLevel ~= 0 or q.key.itemSuffix ~= 0 then return false, "the selling question wants the key without item level and suffix" end
		if q.separate then return false, "the game never asks the selling question with your own auctions apart" end
		HELD[kstr(q.key)] = onSale(id)
		FIRE("ITEM_SEARCH_RESULTS_UPDATED", keycopy(q.key))
		return true
	end
	if commodity then
		HELD_COMMODITY[id] = COMMODITY_RESULTS[id] or {}
		FIRE("COMMODITY_SEARCH_RESULTS_UPDATED", id)
		return true
	end
	local rows = {}
	for _, r in ipairs(onSale(id)) do
		if kstr(r.itemKey) == kstr(q.key) then rows[#rows + 1] = r end
	end
	HELD[kstr(q.key)] = rows
	FIRE("ITEM_SEARCH_RESULTS_UPDATED", keycopy(q.key))
	return true
end
--- The game's own pages ask about something (its Buy tab; its selling page after a right-click in the bags), the way
--- the game asks. GAME_ASKS has the auction house answer at once.
function GAME_QUESTION(key, selling)
	local id = key.itemID
	if KIND[id] == 2 then
		ASKED = { kind = "search", key = keycopy({ itemID = id }), sorts = {}, separate = false }
	elseif selling and EQUIP[id] then
		ASKED = { kind = "sell", key = keycopy({ itemID = id }), sorts = { 4, 3 }, separate = false }
	else
		ASKED = { kind = "search", key = keycopy(key), sorts = { 4, 3 }, separate = false }
	end
	READY = false
end
function GAME_ASKS(key, selling)
	GAME_QUESTION(key, selling)
	return SERVE()
end
C_AuctionHouse = {
	SupportsCopperValues = function() return COPPER end,
	ReplicateItems = function() AH[#AH + 1] = { "ReplicateItems" } end,
	GetNumReplicateItems = function() return #REPL end,
	GetReplicateItemInfo = function(i)
		if i < 0 or i >= #REPL then error("GetReplicateItemInfo: no auction " .. i) end
		READS = (READS or 0) + 1
		local a = REPL[i + 1]
		return nil, nil, a[1], 1, true, 1, "", 0, 0, a[2], 0, nil, nil, nil, nil, 0, a[3], true
	end,
	IsThrottledMessageSystemReady = function() return READY end,
	SendSellSearchQuery = function(key, sorts, separate)
		question("SendSellSearchQuery", "sell", key, sorts, separate)
		AH[#AH + 1] = { "SendSellSearchQuery", key.itemID }
	end,
	SendSearchQuery = function(key, sorts, separate)
		question("SendSearchQuery", "search", key, sorts, separate)
		AH[#AH + 1] = { "SendSearchQuery", key.itemID }
	end,
	GetNumCommoditySearchResults = function(id)
		if type(id) ~= "number" then error("GetNumCommoditySearchResults: bad item id", 2) end
		return #(HELD_COMMODITY[id] or {})
	end,
	GetCommoditySearchResultInfo = function(id, i) return (HELD_COMMODITY[id] or {})[i] end,
	HasFullCommoditySearchResults = function(id) return HELD_COMMODITY[id] ~= nil end,
	GetNumItemSearchResults = function(key) needKey("GetNumItemSearchResults", key) return #(HELD[kstr(key)] or {}) end,
	GetItemSearchResultInfo = function(key, i) needKey("GetItemSearchResultInfo", key) return (HELD[kstr(key)] or {})[i] end,
	HasFullItemSearchResults = function(key) needKey("HasFullItemSearchResults", key) return HELD[kstr(key)] ~= nil end,
	IsSellItemValid = function(loc) local s = slotInfo(loc) return s ~= nil and not s.noAH and not s.isBound end,
	-- The key of a thing in the bags: equipment carries its item level and suffix.
	GetItemKeyFromItem = function(loc) local s = slotInfo(loc) return keycopy({ itemID = s.itemID, itemLevel = EQUIP[s.itemID] and LEVEL[s.itemID] or 0, itemSuffix = SUFFIX[s.itemID] }) end,
	MakeItemKey = function(id, level, suffix, pet) return keycopy({ itemID = id, itemLevel = level, itemSuffix = suffix, battlePetSpeciesID = pet }) end,
	GetItemCommodityStatus = function(loc) local s = slotInfo(loc) return KIND[s.itemID] or 1 end,
	GetAvailablePostCount = function(loc)
		local s, n = slotInfo(loc), 0
		for _, slots in pairs(BAGS) do for _, x in pairs(slots) do if x.hyperlink == s.hyperlink then n = n + x.stackCount end end end
		return n
	end,
	GetBrowseResults = function() return BROWSE end,
	CalculateCommodityDeposit = function(id, d, q) return 10 * d * q end,
	CalculateItemDeposit = function(loc, d, q) return 20 * d * q end,
	PostCommodity = function(loc, d, q, u) AH[#AH + 1] = { "PostCommodity", loc.bag, loc.slot, d, q, u } return NEEDS end,
	PostItem = function(loc, d, q, bid, buyout) AH[#AH + 1] = { "PostItem", loc.bag, loc.slot, d, q, bid or "nil", buyout } return NEEDS end,
	ConfirmPostCommodity = function(loc, d, q, u) AH[#AH + 1] = { "ConfirmPostCommodity", loc.bag, loc.slot, d, q, u } end,
	ConfirmPostItem = function(loc, d, q, bid, buyout) AH[#AH + 1] = { "ConfirmPostItem", loc.bag, loc.slot, d, q, bid or "nil", buyout } end,
	-- Searching by name, buying, your auctions and cancelling.
	SendBrowseQuery = function(q) AH[#AH + 1] = { "SendBrowseQuery", q.searchString, #q.filters } QUERY = q end,
	GetItemKeyInfo = function(key) needKey("GetItemKeyInfo", key) return KEYINFO[key.itemID] end,
	HasFullBrowseResults = function() return FULL end,
	RequestMoreBrowseResults = function() AH[#AH + 1] = { "RequestMoreBrowseResults" } end,
	StartCommoditiesPurchase = function(id, q) AH[#AH + 1] = { "StartCommoditiesPurchase", id, q } end,
	ConfirmCommoditiesPurchase = function(id, q) AH[#AH + 1] = { "ConfirmCommoditiesPurchase", id, q } end,
	CancelCommoditiesPurchase = function() AH[#AH + 1] = { "CancelCommoditiesPurchase" } end,
	PlaceBid = function(id, amount) AH[#AH + 1] = { "PlaceBid", id, amount } end,
	QueryOwnedAuctions = function(sorts)
		if type(sorts) ~= "table" then error("QueryOwnedAuctions: sorts must be a table", 2) end
		AH[#AH + 1] = { "QueryOwnedAuctions", #sorts }
	end,
	GetNumOwnedAuctions = function() return #OWNED end,
	GetOwnedAuctionInfo = function(i) return OWNED[i] end,
	CanCancelAuction = function(id) return not NOCANCEL[id] end,
	GetCancelCost = function(id) return CANCELCOST[id] or 0 end,
	CancelAuction = function(id) AH[#AH + 1] = { "CancelAuction", id } end,
}
C_Item.GetCurrentItemLevel = function(loc) local s = slotInfo(loc) return s and (LEVEL[s.itemID] or 1) or nil end
KEYINFO = {
	[2589] = { itemName = "Linen Cloth", quality = 1, iconFileID = "icon2589", isCommodity = true, isEquipment = false },
	[2592] = { itemName = "Wool Cloth", quality = 1, iconFileID = "icon2592", isCommodity = true, isEquipment = false },
	[2318] = { itemName = "Light Leather", quality = 1, iconFileID = "icon2318", isCommodity = true, isEquipment = false },
	[7000] = { itemName = "Heavy Sword", quality = 3, iconFileID = "icon7000", isCommodity = false, isEquipment = true },
}
FULL, OWNED, NOCANCEL, CANCELCOST = true, {}, {}, {}
function LAST(kind) for i = #AH, 1, -1 do if not kind or AH[i][1] == kind then return AH[i] end end end
function COUNT(kind) local n = 0 for _, c in ipairs(AH) do if c[1] == kind then n = n + 1 end end return n end

-- Tooltips: the item and unit post-calls the add-on adds.
POSTCALLS = {}
TooltipDataProcessor = { AddTooltipPostCall = function(kind, fn) POSTCALLS[kind] = fn end }
function TOOLTIP() local t = { lines = {} } function t:AddDoubleLine(a, b) self.lines[#self.lines + 1] = { a, b } end function t:AddLine(a) self.lines[#self.lines + 1] = { a } end return t end

-- The game's auction window, as its XML and its OnLoad build it: 800 by 538, a portrait above everything, the money
-- box at the bottom left, a page whose pieces sit far above the window's level (the selling page's Create Auction
-- button, at 350) or in a higher layer (a favourite star), and its three tabs: made from the display-mode tab
-- template with the XML's anchors (the first at the bottom left, the others 15 into the one before), then counted
-- by PanelTemplates_SetNumTabs as the window loads, which sets them three apart.
AUCTION_HOUSE_POST_BUTTON = "Create Auction"
-- A Shift-clicked link, as the game handles it (Blizzard_ChatFrameBase, ChatFrameUtil.InsertLink): an open chat box
-- takes it; else the auction window, when it is up and on its Buy page, writes the item's name into its own search box
-- and says it took it; else nobody did. The older name is the same function. A bag button then opens its stack-split
-- box when nobody took the link (ContainerFrameItemButton's modified click).
CHATBOX, CHAT_TEXT, GAME_SEARCH = nil, nil, nil
ChatFrameUtil = {
	GetActiveWindow = function() return CHATBOX end,
	InsertLink = function(text)
		if not text then return false end
		if CHATBOX then CHAT_TEXT = text return true end
		if AuctionHouseFrame and AuctionHouseFrame:IsVisible() then
			local item = string.find(text, "item:", 1, true) and string.match(text, "%[(.-)%]") or nil
			if item and AuctionHouseFrame.displayMode == "Buy" then GAME_SEARCH = item return true end
		end
		return false
	end,
}
ChatEdit_InsertLink = ChatFrameUtil.InsertLink
ChatEdit_GetActiveWindow = ChatFrameUtil.GetActiveWindow
function GetCurrentKeyBoardFocus() return FOCUS end
StackSplitFrame = CreateFrame("Frame", "StackSplitFrame", UIParent)
StackSplitFrame:Hide()
function SHIFT_CLICK(link, stack, old)
	local took
	if old then took = ChatEdit_InsertLink(link) else took = ChatFrameUtil.InsertLink(link) end
	if not took and stack then StackSplitFrame:Show() end
	return took
end
function BUILD_WINDOW()
	local w = CreateFrame("Frame", "AuctionHouseFrame", UIParent)
	w:SetSize(800, 538) w:SetPoint("TOPLEFT", 40, -110) w:EnableMouse(true) w:SetFrameLevel(5)
	w:SetToplevel(true) -- as the game's: raised over the other windows of its layer whenever something of it is clicked
	w.PortraitContainer = CreateFrame("Frame", nil, w) w.PortraitContainer:SetFrameLevel(400) w.PortraitContainer:SetSize(1, 1) w.PortraitContainer:SetPoint("TOPLEFT")
	w.NineSlice = CreateFrame("Frame", nil, w, "NineSlicePanelTemplate")
	w.MoneyFrameBorder = CreateFrame("Frame", nil, w) w.MoneyFrameBorder:SetSize(158, 19) w.MoneyFrameBorder:SetPoint("BOTTOMLEFT", 5, 6) w.MoneyFrameBorder:EnableMouse(true)
	local modes = { "Buy", "Sell", "Auctions" }
	local prev
	for i, mode in ipairs(modes) do
		local tab = CreateFrame("Button", "AuctionHouseFrame" .. mode .. "Tab", w, "AuctionHouseFrameDisplayModeTabTemplate")
		tab:SetText(mode) tab.displayMode = mode
		if prev then tab:SetPoint("LEFT", prev, "RIGHT", -15, 0) else tab:SetPoint("BOTTOMLEFT", 20, -28) end
		PanelTemplates_TabResize(tab, 20, nil, 70)
		w[mode .. "Tab"] = tab
		prev = tab
	end
	PanelTemplates_SetNumTabs(w, #w.Tabs)
	w.page = CreateFrame("Frame", nil, w) w.page:SetPoint("TOPLEFT", 4, -69) w.page:SetPoint("BOTTOMRIGHT", -4, 27)
	w.PostButton = CreateFrame("Button", nil, w.page) w.PostButton:SetFrameLevel(350) w.PostButton:SetSize(194, 22) w.PostButton:SetPoint("TOPLEFT", 85, -300)
	w.PostButton:SetScript("OnClick", function() GAME_CLICKS = (GAME_CLICKS or 0) + 1 end)
	w.Star = CreateFrame("Button", nil, w.page) w.Star:SetFrameStrata("HIGH") w.Star:SetSize(20, 20) w.Star:SetPoint("TOPRIGHT", -6, -6)
	w.Star:SetScript("OnClick", function() GAME_CLICKS = (GAME_CLICKS or 0) + 1 end)
	MODES = {}
	function w:SetDisplayMode(mode)
		MODES[#MODES + 1] = mode
		if self.displayMode == mode then return end -- as the game's: nothing more when the mode is the same
		self.displayMode = mode
		for i, m in ipairs(modes) do if m == mode then PanelTemplates_SetTab(self, i) end end
	end
	LOCKED, UNLOCKS = {}, 0
	function w:SetPostItem(loc)
		local bag, slot = loc:GetBagAndSlot()
		if not C_AuctionHouse.IsSellItemValid({ bag = bag, slot = slot }) then return end
		self:SetDisplayMode("Sell")
		self.postItem = loc
		LOCKED[bag .. ":" .. slot] = true
		-- As the game's selling page: it asks the auction house about the item it was given.
		GAME_QUESTION(C_AuctionHouse.GetItemKeyFromItem({ bag = bag, slot = slot }), true)
	end
	w:RegisterEvent("AUCTION_HOUSE_POST_WARNING")
	-- As the game's: each time the window opens it sets its Buy page.
	w:SetScript("OnShow", function(self) self:SetDisplayMode("Buy") end)
	w:SetDisplayMode("Buy")
	return w
end
function BAGSLOT(bag, slot) return { GetBagAndSlot = function() return bag, slot end } end
-- Another add-on's tab under the window, made the way a guide add-on makes its own: from the game's display-mode tab
-- template with the window as its parent (so it joins the window's own list of tabs), sized as the game sizes its
-- tabs, three after the list's last, drawn unpicked. Its click empties the window's display mode, unpicks every tab
-- of the list and picks itself.
function NEIGHBOUR_TAB(w, text)
	local prev = w.Tabs[#w.Tabs]
	local tab = CreateFrame("Button", nil, w, "AuctionHouseFrameDisplayModeTabTemplate")
	tab:SetText(text)
	PanelTemplates_TabResize(tab, 20, nil, 70)
	tab:SetPoint("TOPLEFT", prev, "TOPRIGHT", 3, 0)
	PanelTemplates_DeselectTab(tab)
	tab:SetScript("OnClick", function(self)
		w:SetDisplayMode({})
		w.displayMode = nil
		for _, t in ipairs(w.Tabs) do PanelTemplates_DeselectTab(t) end
		PanelTemplates_SelectTab(self)
	end)
	return tab
end
C_Item.UnlockItem = function(loc) local bag, slot = loc:GetBagAndSlot() LOCKED[bag .. ":" .. slot] = nil UNLOCKS = UNLOCKS + 1 end

-- What the layout must hold to, for every page: no text cut short by its box, nothing of Grimoire's outside the
-- window, no two of its buttons or boxes on top of each other.
function LINT(root, window, allow)
	local out = {}
	local wl, wb, ww, wh = RECT(window)
	local taking = {}
	for _, o in ipairs(ALL) do
		local inside, p = false, o
		while p do if p == root then inside = true break end p = p._parent end
		if inside and o:IsVisible() then
			local l, b, w, h = RECT(o)
			if o._kind == "FontString" and l then
				local text = VISIBLE((REVEAL(o._text)))
				if text ~= "" and o._wrap == false and o:IsTruncated() and not (allow and allow(o, text)) then out[#out + 1] = "cut short: " .. text end
				if text ~= "" and (l < wl - 1 or l + w > wl + ww + 1 or b < wb - 30 or b + h > wb + wh + 1) then out[#out + 1] = "outside the window: " .. text end
			elseif (o._kind == "Button" or o._kind == "EditBox" or o._kind == "CheckButton" or o._kind == "ItemButton") and l and o._mouse and not o._row then
				taking[#taking + 1] = { o, l, b, w, h }
			end
		end
	end
	for i = 1, #taking do
		for j = i + 1, #taking do
			local a, c = taking[i], taking[j]
			local related, p = false, a[1]._parent
			while p do if p == c[1] then related = true end p = p._parent end
			p = c[1]._parent
			while p do if p == a[1] then related = true end p = p._parent end
			if not related and a[2] < c[2] + c[4] - 0.5 and c[2] < a[2] + a[4] - 0.5 and a[3] < c[3] + c[5] - 0.5 and c[3] < a[3] + a[5] - 0.5 then
				out[#out + 1] = "on top of each other: " .. tostring(a[1]._label or a[1]._kind) .. " and " .. tostring(c[1]._label or c[1]._kind)
			end
		end
	end
	return out
end
`, 'world');

addon(['Core.lua', 'GearScore.lua', 'Tooltip.lua', 'Auction.lua', 'AuctionBuy.lua', 'UI/Widgets.lua', 'UI/Kit.lua', 'UI/AuctionSell.lua', 'UI/AuctionShop.lua', 'UI/AuctionCancel.lua']);

/* ── The tests ───────────────────────────────────────────────────────────── */

run(String.raw`
local ns, A = NS, NS.Auction
local fails, count = {}, 0
local function check(what, ok, detail) count = count + 1 if not ok then fails[#fails + 1] = what .. (detail and (": " .. tostring(detail)) or "") end end
local function eq(what, got, want) check(what, got == want, "got " .. tostring(got) .. ", want " .. tostring(want)) end
local function call(what, c, ...) local want = { ... } local ok = c ~= nil for i, v in ipairs(want) do ok = ok and c[i + 1] == v end check(what, ok, c and table.concat((function() local t = {} for i = 1, #c do t[i] = tostring(c[i]) end return t end)(), " ") or "no call") end
local heard = {}
for _, m in ipairs({ "AUCTION", "AUCTION_ROWS", "AUCTION_POSTED", "AUCTION_FOUND", "AUCTION_QUOTE", "AUCTION_BOUGHT", "AUCTION_MINE" }) do ns.Listen(m, function() heard[m] = (heard[m] or 0) + 1 end) end

FIRE("ADDON_LOADED", "GrimoireForever")
FIRE("PLAYER_LOGIN")
FLUSH()

-- The full scan: every auction, from 0, each item's lowest price per unit.
eq("a full scan is allowed at first", A.ScanWait(), 0)
REPL = { { 20, 2000, 2589 }, { 5, 400, 2589 }, { 1, 0, 2592 }, { 1, 15000, 7000 }, { 3, 1000, 2592 } }
check("the scan starts", A.Scan())
eq("it asks the game once", COUNT("ReplicateItems"), 1)
check("it is running", (A.Scanning()))
FIRE("REPLICATE_ITEM_LIST_UPDATE")
ADVANCE(1)
check("it is over", not A.Scanning())
eq("Linen: the cheaper per unit of two auctions", A.Price(2589), 80)
eq("Wool: an auction with no buyout does not count", A.Price(2592), 333)
eq("the sword", A.Price(7000), 15000)
eq("auctions read", A.Book().n, 4)
check("the next scan waits for the game's 15 minutes", A.ScanWait() > 890, A.ScanWait())
local ok, why = A.Scan()
check("a scan too soon is refused", not ok and why and why:find("15 minutes"), why)
eq("and the game is not asked", COUNT("ReplicateItems"), 1)
-- The answer takes the game as long as its auction house is big (37 seconds for 300,000 auctions on December 15,
-- 2026; none after a minute six days later): a scan waits five minutes for it.
NOW = NOW + 901
local asked = { { 20, 1000, 2589 }, { 1, 9000, 7000 } }
REPL = {}
check("a scan after 15 minutes starts", A.Scan())
ADVANCE(30)
local before = A.Book().full
FIRE("REPLICATE_ITEM_LIST_UPDATE")
ADVANCE(1)
check("an event with an empty list is no answer: the scan goes on waiting", (A.Scanning()) and A.Book().full == before)
REPL = asked
ADVANCE(59)
local running, _, total, waited = A.Scanning()
check("unanswered after a minute and a half, it still waits", running and total == 0 and waited >= 90 and waited < 92, waited)
FIRE("REPLICATE_ITEM_LIST_UPDATE")
ADVANCE(1)
check("the answer that took its time is read", not A.Scanning())
eq("Linen at today's price", A.Price(2589), 50)
eq("the prices are dated now", A.Book().full, time())
check("and nothing is said against the scan", A.note == nil and A.unanswered == nil, A.note)
-- The game says the same list again as it learns each item: that is not a new list.
local reads = READS
FIRE("REPLICATE_ITEM_LIST_UPDATE")
ADVANCE(1)
eq("the same list said again is not read again", READS, reads)
-- No answer at all (a full scan in the last 15 minutes, on another character): the scan gives up after five minutes.
NOW = NOW + 901
REPL = { { 10, 400, 2589 } }
local dated = A.Book().full
check("the next scan starts", A.Scan())
ADVANCE(299)
check("after four minutes fifty-nine it still waits", (A.Scanning()))
ADVANCE(2)
check("unanswered after five minutes, it gives up", not A.Scanning())
check("and says why", A.note and A.note:find("did not answer in 5 minutes", 1, true) and A.unanswered ~= nil, A.note)
check("the next one waits again", A.ScanWait() > 0)
eq("prices from the scan before stay", A.Price(2589), 50)
eq("and so does their date", A.Book().full, dated)
-- Should the answer still come, it is read: no answer of the game's is thrown away.
ADVANCE(60)
FIRE("REPLICATE_ITEM_LIST_UPDATE")
check("an answer after the scan gave up is read all the same", (A.Scanning()))
ADVANCE(1)
check("to its end", not A.Scanning())
eq("Linen at the late answer's price", A.Price(2589), 40)
check("the prices are dated now, and nothing more is said", A.Book().full == time() and A.note == nil and A.unanswered == nil, A.note)
-- A list nobody here asked for (another add-on's scan, or one asked for before the interface was loaded again).
ADVANCE(30)
REPL = { { 1, 77, 2589 }, { 2, 500, 2592 } }
local asked = COUNT("ReplicateItems")
FIRE("REPLICATE_ITEM_LIST_UPDATE")
ADVANCE(1)
eq("a list the game hands over unasked is read", A.Price(2589), 77)
eq("and the game is asked for nothing", COUNT("ReplicateItems"), asked)
-- A long list is read a piece per frame, and what comes while it is read is read too.
REPL = {}
for i = 1, 4500 do REPL[i] = { 1, 1000 + i, 90000 + i } end
FIRE("REPLICATE_ITEM_LIST_UPDATE")
ADVANCE(1)
local _, done, of = A.Scanning()
check("a long list: its first piece after one frame", done == 2000 and of == 4500, done)
for i = 4501, 5200 do REPL[i] = { 1, 1000 + i, 90000 + i } end
FIRE("REPLICATE_ITEM_LIST_UPDATE")
ADVANCE(1)
_, done, of = A.Scanning()
check("more of the list comes while it is read: it is counted in", done == 4000 and of == 5200, of)
for i = 5201, 5300 do REPL[i] = { 1, 1000 + i, 90000 + i } end
ADVANCE(3)
check("and so is what came without a word from the game: read to the very end", not A.Scanning() and A.Price(95300) == 6300 and A.Price(90001) == 1001, A.Price(95300))
eq("every auction counted", A.Book().n, 5300)
-- The game takes its list back before all of it was read: what was read is kept, the prices are not dated by it.
ADVANCE(1000)
REPL = {}
for i = 1, 4500 do REPL[i] = { 1, 5000 + i, 90000 + i } end
dated = A.Book().full
FIRE("REPLICATE_ITEM_LIST_UPDATE")
ADVANCE(1)
REPL = { { 1, 9, 90001 } }
ADVANCE(1)
check("the list taken back half-way: the scan stops, with no error", not A.Scanning())
check("what was read of it is kept, the rest stays as it was", A.Price(90001) == 5001 and A.Price(92000) == 7000 and A.Price(94500) == 5500, A.Price(94500))
check("the prices are not dated by it, and it is said", A.Book().full == dated and A.note ~= nil and A.note:find("took its list of auctions back", 1, true) ~= nil, A.note)
REPL = { { 20, 1000, 2589 }, { 1, 15000, 7000 } }
FIRE("REPLICATE_ITEM_LIST_UPDATE")
ADVANCE(1)
check("the next whole list dates them again", A.Book().full == time() and A.note == nil and A.Price(2589) == 50, A.note)

-- Your bags: one entry per thing, with its count across the bags; bound and refused things left out.
local groups = A.Sellable()
eq("two groups", #groups, 2)
eq("weapons first", groups[1].name, "Weapon")
eq("then trade goods", groups[2].name, "Trade Goods")
local linen, wool, sword
for _, g in ipairs(groups) do for _, e in ipairs(g.items) do if e.id == 2589 then linen = e elseif e.id == 2592 then wool = e elseif e.id == 7000 then sword = e end end end
eq("Linen counted across two stacks", linen and linen.count, 25)
check("Linen is a commodity", linen and linen.commodity)
check("the sword is not", sword and not sword.commodity)
local total = 0
for _, g in ipairs(groups) do total = total + #g.items end
eq("the Hearthstone and the quest item are left out", total, 3)

-- The reagent bag is one of your bags (the game numbers it after the four, and counts its bags to it): what it holds
-- is offered too, counted with the same thing in the other bags, and found again by its bag and slot.
NUM_REAGENTBAG_SLOTS, NUM_TOTAL_EQUIPPED_BAG_SLOTS = 1, 5
eq("the last bag carried is the reagent bag", ns.LastBag(), 5)
BAGS[5] = { [1] = ITEM(2318, 7), [3] = ITEM(2589, 10) }
local function find(id) for _, g in ipairs(A.Sellable()) do for _, e in ipairs(g.items) do if e.id == id then return e end end end end
local leather = find(2318)
check("what the reagent bag holds is offered for sale", leather ~= nil and leather.count == 7 and leather.bag == 5 and leather.slot == 1, leather and leather.bag)
eq("and counted with the same thing in the other bags", find(2589).count, 35)
check("an item of the reagent bag is found again by its bag and slot", A.EntryAt(5, 1) ~= nil and A.EntryAt(5, 1).id == 2318)
check("with its key and kind read from its place, as for the other bags", leather.key ~= nil and leather.commodity == find(2589).commodity)
-- A client that says how many reagent bags there are but not how many bags in all.
NUM_TOTAL_EQUIPPED_BAG_SLOTS = nil
eq("the last bag from the two counts", ns.LastBag(), 5)
check("the reagent bag's things are still offered", find(2318) ~= nil)
-- A client with no reagent bag: the four bags, as before.
NUM_REAGENTBAG_SLOTS = nil
eq("no reagent bag in the client: the fourth bag is the last", ns.LastBag(), 4)
check("and nothing is asked of a fifth", find(2318) == nil and find(2589).count == 25)
BAGS[5] = nil
NUM_REAGENTBAG_SLOTS, NUM_TOTAL_EQUIPPED_BAG_SLOTS = 1, 5

-- One item's auctions: the search waits for the game's throttle.
READY = false
check("Linen is looked up", A.Lookup(linen))
eq("no search while the game is busy", COUNT("SendSearchQuery") + COUNT("SendSellSearchQuery"), 0)
READY = true
FIRE("AUCTION_HOUSE_THROTTLED_SYSTEM_READY")
call("then the search goes, for Linen: the plain search, as the game asks about a commodity", LAST("SendSearchQuery"), 2589)
eq("and not the selling question, which is for gear", COUNT("SendSellSearchQuery"), 0)
eq("with no sort, as the game sends none for a commodity", #ASKED.sorts, 0)
eq("and your own auctions among the others, as the game's selling page asks", ASKED.separate, false)
COMMODITY_RESULTS[2589] = { { unitPrice = 95, quantity = 10, numOwnerItems = 0 }, { unitPrice = 90, quantity = 4, numOwnerItems = 0 }, { unitPrice = 120, quantity = 50, numOwnerItems = 0 } }
check("the auction house answers it", SERVE())
eq("cheapest first", A.rows[1].unit, 90)
eq("the price kept for tooltips", A.Price(2589), 90)
eq("the price to ask: the cheapest, exactly", A.Suggest(2589), 90)
eq("whole-silver prices: the cheapest too", A.Suggest(2589, { { unit = 200 }, { unit = 300 } }), 200)
eq("yours the cheapest: yours", A.Suggest(2589, { { unit = 150, mine = true }, { unit = 200 } }), 150)
eq("somebody under yours: theirs", A.Suggest(2589, { { unit = 150, mine = true }, { unit = 140 } }), 140)
eq("a bid-only auction sets no price", A.Suggest(2589, { { bid = 50 }, { unit = 170 } }), 170)
eq("nothing on sale: the price seen last", A.Suggest(2589, {}), 90)
COPPER = false
eq("whole silver only: the cheapest, in whole silver", A.Suggest(2589, { { unit = 1300 } }), 1300)
eq("and a price with copper is rounded down to silver", A.Suggest(2589, { { unit = 1350 } }), 1300)
eq("never under a silver", A.Fit(40), 100)
COPPER = true
ITEM_RESULTS[7000] = { { buyoutAmount = 16000, quantity = 3, containsOwnerItem = false, itemKey = { itemID = 7000, itemLevel = 30 } }, { bidAmount = 9000, quantity = 1, containsOwnerItem = true, itemKey = { itemID = 7000, itemLevel = 30 } } }
eq("the sword in the bags has its item level in its key", C_AuctionHouse.GetItemKeyFromItem({ bag = 0, slot = 3 }).itemLevel, 30)
check("the sword is looked up", A.Lookup(sword))
call("with the game's selling question for gear", LAST("SendSellSearchQuery"), 7000)
eq("its key sent without the item level", ASKED.key.itemLevel, 0)
eq("sorted by buyout, then bid, as the game sorts it", table.concat(ASKED.sorts, ","), "4,3")
eq("and not with your own auctions apart", ASKED.separate, false)
check("the auction house answers it", SERVE())
eq("items: a buyout first", A.rows[1].buyout, 16000)
eq("three identical auctions on one line: the price of one item is its buyout, undivided", A.rows[1].unit, 16000)
eq("and that is the price to ask", A.Suggest(7000), 16000)
eq("the three are counted", A.rows[1].quantity, 3)
eq("a bid-only auction last, with no price per unit", A.rows[2].unit, nil)
-- Gear of another item level is listed, and does not set the price: the game's own selling page leaves it out.
ITEM_RESULTS[7000][3] = { buyoutAmount = 12000, quantity = 1, containsOwnerItem = false, itemKey = { itemID = 7000, itemLevel = 35 } }
A.Lookup(sword)
SERVE()
eq("an auction of another item level is listed first when it is the cheapest", A.rows[1].buyout, 12000)
eq("with its level", A.rows[1].level, 35)
eq("and the price to ask stays the cheapest of the sword's own level", A.Suggest(7000), 16000)
sword.quality = 2
A.Lookup(sword)
SERVE()
eq("a green item: the cheapest of any level, as in the game's page", A.Suggest(7000), 12000)
sword.quality = 3
ITEM_RESULTS[7000][3] = nil
-- Gear whose selling question brings nothing: asked once more the plain way, under its own key.
HELD = {} -- nothing held from before
A.Lookup(sword)
call("the sword, the selling question first", LAST(), 7000)
eq("which is the game's for gear", LAST()[1], "SendSellSearchQuery")
LOSE()
ADVANCE(5, 1)
eq("unanswered: asked again with the plain search", LAST()[1], "SendSearchQuery")
eq("under the sword's own key", ASKED.key.itemLevel, 30)
check("which is answered", SERVE())
eq("and the price comes from it", A.Suggest(7000), 16000)
eq("with no word of trouble", A.lookNote, nil)
ADVANCE(9, 1)
eq("and none later", A.lookNote, nil)
-- A slow answer to the selling question, come after the second question was made ready: it serves all the same.
HELD = {}
A.Lookup(sword)
ADVANCE(5, 1)
eq("the second question waits while the first is out", LAST()[1], "SendSellSearchQuery")
check("the first is answered late", SERVE())
eq("and serves", A.rows[1] and A.rows[1].buyout, 16000)
while ASKED do SERVE() end
ADVANCE(9, 1)
eq("no word of trouble after it either", A.lookNote, nil)
-- A thing that is neither a commodity nor gear: the plain search, under its own key, sorted as the game sorts items.
KIND[8000], KEYINFO[8000] = 1, { itemName = "Odd Thing", quality = 1, iconFileID = "icon8000", isCommodity = false, isEquipment = false }
local odd = { id = 8000, link = "|Hitem:8000|h[Odd Thing]|h", bag = 3, slot = 9, quality = 1, commodity = false, key = { itemID = 8000, itemLevel = 12, itemSuffix = 0, battlePetSpeciesID = 0 } }
local sells = COUNT("SendSellSearchQuery")
check("it is looked up", A.Lookup(odd))
call("with the plain search", LAST("SendSearchQuery"), 8000)
eq("not the selling question", COUNT("SendSellSearchQuery"), sells)
eq("under its own key", ASKED.key.itemLevel, 12)
eq("sorted by buyout, then bid", table.concat(ASKED.sorts, ","), "4,3")
ITEM_RESULTS[8000] = { { buyoutAmount = 700, quantity = 1, containsOwnerItem = false, itemKey = { itemID = 8000, itemLevel = 12 } } }
check("the auction house answers it", SERVE())
eq("and its price is read", A.Suggest(8000), 700)
-- A thing the game gives no key for: the page is told why, and waits for nothing.
local ok0, why0 = A.Lookup({ id = 8001, link = "x", bag = 3, slot = 10 })
check("no key from the game: no look-up, and a word why", ok0 == false and type(why0) == "string", why0)
-- A question the auction house does not answer leaves no page waiting.
local rowsHeard = heard.AUCTION_ROWS or 0
KIND[2592] = 2
A.Lookup(wool)
LOSE()
ADVANCE(9, 1)
check("an unanswered look-up is given up", (heard.AUCTION_ROWS or 0) > rowsHeard)
check("with a word about it", A.lookNote and A.lookNote:find("did not answer"), A.lookNote)
eq("and no rows", #A.rows, 0)
READY = false
A.Lookup(wool)
ADVANCE(9, 1)
check("a look-up the game never took is given up too", A.lookNote and A.lookNote:find("busy"), A.lookNote)
READY = true
-- An answer the game holds without having named it is read all the same.
COMMODITY_RESULTS[2592] = { { unitPrice = 400, quantity = 5, numOwnerItems = 0 } }
A.Lookup(wool)
HELD_COMMODITY[2592] = COMMODITY_RESULTS[2592]
LOSE()
ADVANCE(3, 1)
eq("the answer held by the game is read without its event", A.rows[1] and A.rows[1].unit, 400)
eq("with no word of trouble", A.lookNote, nil)
HELD_COMMODITY[2592], COMMODITY_RESULTS[2592] = nil, nil
A.Lookup(sword)
SERVE()

-- Posting: what the game is asked, in its own terms.
eq("most Linen at once: all of it", A.MaxQuantity(linen), 25)
eq("a commodity's deposit by item", A.Deposit(linen, 2, 10), 200)
eq("an item's deposit by its place", A.Deposit(sword, 3, 1), 60)
eq("Linen posts", A.Post(linen, 30, 89, 2), "posted")
call("PostCommodity: its slot, the duration, all 25, the unit price", LAST("PostCommodity"), 0, 1, 2, 25, 89)
eq("the sword posts", A.Post(sword, 1, 15000, 3), "posted")
call("PostItem: no bid, the buyout of each item", LAST("PostItem"), 0, 3, 3, 1, "nil", 15000)
NEEDS = true
eq("a price far from the market: the game asks first", A.Post(linen, 5, 89, 1), "confirm")
check("the post waits", A.Pending())
check("Post anyway sends it", A.Confirm())
call("ConfirmPostCommodity with the same post", LAST("ConfirmPostCommodity"), 0, 1, 1, 5, 89)
check("nothing waits after", not A.Pending())
NEEDS = false
COPPER = false
A.Post(linen, 5, 1234, 2)
call("whole silver only: the price is rounded down to it", LAST("PostCommodity"), 0, 1, 2, 5, 1200)
COPPER = true
local posts = COUNT("PostCommodity")
BAGS[0][1] = ITEM(2318, 4)
local res, msg = A.Post(linen, 5, 89, 2)
check("bags changed under it: no post", res == nil and msg and msg:find("bags changed"), msg)
eq("and nothing sent", COUNT("PostCommodity"), posts)
FILL()
KIND[2592] = 0
res, msg = A.Post(wool, 1, 300, 2)
check("an item the game has not loaded: no post", res == nil and msg and msg:find("loading"), msg)
KIND[2592] = 2
FIRE("AUCTION_HOUSE_AUCTION_CREATED", 1)
eq("a new auction is heard", heard.AUCTION_POSTED, 1)

-- The game's own Buy tab: what it lists, and what you search there, goes into the prices.
BROWSE = {
	{ itemKey = { itemID = 2318, itemLevel = 0, itemSuffix = 0, battlePetSpeciesID = 0 }, minPrice = 75, totalQuantity = 40 },
	{ itemKey = { itemID = 2318, itemLevel = 0, itemSuffix = 0, battlePetSpeciesID = 0 }, minPrice = 60, totalQuantity = 3 },
	{ itemKey = { itemID = 9999, itemLevel = 0, itemSuffix = 0, battlePetSpeciesID = 5 }, minPrice = 500, totalQuantity = 1 },
}
FIRE("AUCTION_HOUSE_BROWSE_RESULTS_UPDATED")
eq("browsing keeps the lowest price listed", A.Price(2318), 60)
eq("battle pets are left out", A.Price(9999), nil)
local before = A.rows
COMMODITY_RESULTS[2592] = { { unitPrice = 410, quantity = 5, numOwnerItems = 0 }, { unitPrice = 395, quantity = 2, numOwnerItems = 0 } }
check("the game's own tab searches Wool", GAME_ASKS({ itemID = 2592 }))
eq("a search in the game's own tab keeps its lowest price", A.Price(2592), 395)
check("and leaves the selling tab's rows alone", A.rows == before)
ITEM_RESULTS[7001] = { { buyoutAmount = 30000, quantity = 1, itemKey = { itemID = 7001, itemLevel = 40 } }, { buyoutAmount = 27000, quantity = 1, itemKey = { itemID = 7001, itemLevel = 40 } } }
check("and another sword", GAME_ASKS({ itemID = 7001, itemLevel = 40 }))
eq("an item searched there too", A.Price(7001), 27000)

-- Tooltips: vendor, auction, drop rate; nothing else.
ns.minor = ns.minor or {}
ns.minor[2589] = { "Linen Cloth", 1, "icon", "Drop: Defias Bandit (Westfall), 12.5%" }
local t = TOOLTIP()
POSTCALLS[Enum.TooltipDataType.Item](t, { id = 2589, lines = {} })
eq("three lines", #t.lines, 3)
eq("vendor", t.lines[1] and t.lines[1][1], "Vendor")
eq("vendor price", t.lines[1] and t.lines[1][2], "$13")
eq("auction", t.lines[2] and t.lines[2][2], "$90")
check("drop rate, its creature without the zone", t.lines[3] and t.lines[3][1] == "Drop rate" and t.lines[3][2]:find("^12.5%%") and t.lines[3][2]:find("Defias Bandit", 1, true) and not t.lines[3][2]:find("Westfall"), t.lines[3] and t.lines[3][2])
t = TOOLTIP()
POSTCALLS[Enum.TooltipDataType.Item](t, { id = 2589, lines = { { type = Enum.TooltipDataLineType.SellPrice, price = 13 } } })
eq("the data has a sell price line but the game drew no price (away from a vendor): vendor and auction both show", t.lines[1] and t.lines[1][1], "Vendor")
eq("and the auction line after it", t.lines[2] and t.lines[2][1], "Auction")
t = TOOLTIP()
t.shownMoneyFrames = 1
POSTCALLS[Enum.TooltipDataType.Item](t, { id = 2589, lines = { { type = Enum.TooltipDataLineType.SellPrice, price = 13 } } })
eq("where the game drew its own sell price (at a vendor), no second one", t.lines[1] and t.lines[1][1], "Auction")
t = TOOLTIP()
t.shownMoneyFrames = 0
POSTCALLS[Enum.TooltipDataType.Item](t, { id = 2589, lines = {} })
eq("a tooltip whose money lines were cleared: the vendor line shows", t.lines[1] and t.lines[1][1], "Vendor")
t = TOOLTIP()
t.isShopping = true
t.shownMoneyFrames = 1
POSTCALLS[Enum.TooltipDataType.Item](t, { id = 2589, lines = { { type = Enum.TooltipDataLineType.SellPrice, price = 13 } } })
eq("a comparison tooltip, where the game prints no sell price: the vendor line shows", t.lines[1] and t.lines[1][1], "Vendor")
local chance, who = ns.DropRate(2589)
eq("drop rate parsed", chance, "12.5%")
ns.minor[1] = { "x", 1, "i", "Drop: Moonrage Armorer, 0.82%" }
eq("a creature with no zone", select(2, ns.DropRate(1)), "Moonrage Armorer")
ns.minor[2] = { "x", 1, "i", "Vendor: Kzixx (Duskwood)" }
eq("not a drop: no rate", ns.DropRate(2), nil)


-- Grimoire's pages at the auction house, by clicks. ------------------------------------------------------------------
local W = BUILD_WINDOW()
local guide = NEIGHBOUR and NEIGHBOUR_TAB(W, "Guides") or nil
if PLAIN then NO_TEMPLATES = true NO_ATLAS["*"] = true end
FILL()
COMMODITY_RESULTS[2589] = { { unitPrice = 95, quantity = 10, numOwnerItems = 0 } }
FIRE("AUCTION_HOUSE_SHOW")
FLUSH()
local function under(f, root) while f do if f == root then return true end f = f:GetParent() end return false end
local function button(text) for _, f in ipairs(ALL) do if f._label == text and f:IsVisible() and under(f, W) then return f end end end
local function lint(what, root, allow) for _, problem in ipairs(LINT(root, W, allow)) do check(what .. ": " .. problem, false) end end
DUMPS = {}

-- The tabs under the window: real ones, after the game's own; beside Auctionator, one for all three pages.
local tabShop, tabSell, tabCancel, tabOne = button("Shopping"), button("Selling"), button("Cancelling"), button("Grimoire")
if CROWDED then
	check("beside Auctionator: one tab, named Grimoire", tabOne and not tabSell)
	check("at the right end of the window", tabOne:GetRight() <= W:GetRight() and tabOne:GetRight() > W:GetRight() - 40, tabOne:GetRight())
else
	check("alone: three tabs", tabShop and tabSell and tabCancel and not tabOne)
	-- The whole row under the window: the game's three, another add-on's when there is one, then Grimoire's three.
	-- The game's own stand three apart, tops level: so does every tab of the row, and none reaches into the next.
	local row = { W.BuyTab, W.SellTab, W.AuctionsTab }
	if guide then row[#row + 1] = guide end
	eq("the game's own tabs stand three apart", W.SellTab:GetLeft() - W.BuyTab:GetRight(), 3)
	eq("the first after the last tab of the window's list", tabShop:GetLeft(), row[#row]:GetRight() + 3)
	for _, t in ipairs({ tabShop, tabSell, tabCancel }) do row[#row + 1] = t end
	for i = 2, #row do
		eq("tab " .. i .. " of the row: three after the one before", row[i]:GetLeft() - row[i - 1]:GetRight(), 3)
		eq("tab " .. i .. " of the row: on the same line", row[i]:GetTop(), row[1]:GetTop())
		eq("tab " .. i .. " of the row: as tall", row[i]:GetHeight(), row[1]:GetHeight())
	end
	check("inside the window's width", tabCancel:GetRight() < W:GetRight(), tabCancel:GetRight())
	if not PLAIN then check("made from the game's own tab", tabSell.Left ~= nil and tabSell.LeftActive ~= nil and tabSell.Text ~= nil) end
end
eq("the game's own list of tabs is not added to", #W.Tabs, guide and 4 or 3)
local tab = tabOne or tabSell
-- Another window of the same layer stands higher (the bags, clicked last): the click on the tab raises the game's
-- auction window, and all it holds, over it. Everything below is checked on those raised levels.
local bags = CreateFrame("Frame", "ContainerFrame1", UIParent)
bags:SetSize(120, 160) bags:SetPoint("BOTTOMRIGHT", -4, 4) bags:SetToplevel(true) bags:EnableMouse(true) bags:SetFrameLevel(60)
CLICK(tab)
check("the click raised the game's window over the bags", W:GetFrameLevel() > 60, W:GetFrameLevel())
check("and its far-above pieces with it", W.PostButton:GetFrameLevel() > 400, W.PostButton:GetFrameLevel())
local p = GrimoireForeverAuction
check("its panel opens", p and p:IsShown())
check("on the Selling page", ns.AuctionPageShown("sell"))
check("the tab is drawn picked", tab.selected and not tab:IsEnabled())
check("the game's tabs are drawn unpicked, and take a click", W.BuyTab:IsEnabled() and W.SellTab:IsEnabled() and W.AuctionsTab:IsEnabled())
check("nothing of the game's window was written to", W.displayMode == "Buy" and W.selectedTab == 1 and #MODES == 1)
check("the game's own price warning waits while it is open", not W:IsEventRegistered("AUCTION_HOUSE_POST_WARNING"))
-- The panel covers the game's page, whatever layer its pieces are in, and leaves the rest of the window alone.
local x, y = W.PostButton:GetCenter()
check("the game's Create Auction button, far above its page, is covered", TOPMOST(x, y) ~= W.PostButton and under(TOPMOST(x, y), p))
x, y = W.Star:GetCenter()
check("its favourite star, in a higher layer, is covered too", TOPMOST(x, y) ~= W.Star and under(TOPMOST(x, y), p))
x, y = W.MoneyFrameBorder:GetCenter()
eq("the game's money box is left in sight", TOPMOST(x, y), W.MoneyFrameBorder)
local px, py = W:GetLeft() + 30, W:GetTop() - 40
for _, f in ipairs(ALL) do
	if f:IsVisible() and under(f, p) and f ~= p then
		local l, b, w, h = RECT(f)
		local drawn = f._mouse or f._kind == "Texture" or f._kind == "FontString"
		if drawn and l and px >= l and px <= l + w and py >= b and py <= b + h then
			local owner = (f._kind == "Texture" or f._kind == "FontString") and f:GetParent() or f
			check("what is drawn where the portrait is stays under it", owner:GetFrameStrata() == "MEDIUM" and owner:GetFrameLevel() < W.PortraitContainer:GetFrameLevel(), owner:GetFrameStrata() .. " " .. owner:GetFrameLevel() .. ", the portrait at " .. W.PortraitContainer:GetFrameLevel())
		end
	end
end
-- Goes to a page: its tab under the window, or beside Auctionator the picker inside the panel.
local function go(key)
	if CROWDED then
		if not p:IsShown() then CLICK(tabOne) end
		for _, radio in ipairs(p.switch) do if radio.page == key then CLICK(radio) end end
	else
		CLICK(({ shop = tabShop, sell = tabSell, cancel = tabCancel })[key])
	end
end
if CROWDED then
	eq("beside Auctionator the three pages are picked inside the panel", #p.switch, 3)
	check("the one that is open is marked", p.switch[2]:GetChecked() and not p.switch[1]:GetChecked())
end

-- Selling.
local sell
for _, f in ipairs(ALL) do if f.post and f.qty and f.slots then sell = f end end
check("the Selling page is built", sell ~= nil)
lint("Selling, nothing picked", p)
DUMPS["sell-empty"] = DUMP(UIParent)
local slot
for _, b in ipairs(sell.slots) do if b.entry and b.entry.id == 2589 and b:IsVisible() then slot = b end end
check("Linen is among the bags' things", slot)
local function asked() return COUNT("SendSearchQuery") + COUNT("SendSellSearchQuery") end
local searches = asked()
CLICK(slot)
eq("picking it looks it up", asked(), searches + 1)
check("the page says it is looking", sell.note:IsVisible() and sell.note:GetText() == "Looking it up...", sell.note:GetText())
check("the auction house answers", SERVE())
check("and the page no longer says so", not (sell.note:IsVisible() and sell.note:GetText():find("Looking")), sell.note:GetText())
eq("the price filled in is the lowest one listed, exactly", sell.price:GetAmount(), 95)
eq("all of it to post", sell.qty:GetText(), "25")
check("Post is ready", sell.post:IsEnabled())
local line = sell.list.rows[1]
check("the auctions are listed", line and line:IsVisible() and line.qty:GetText() == "10" and line.price.amount == 95, line and line.qty:GetText())
check("the line the price matches is marked", line.selected)
eq("what posting it costs", sell.deposit.amount, 10 * 2 * 25)
eq("and what it would bring", sell.total.amount, 95 * 25)
CLICK(sell.durations[3])
eq("a duration is kept as the game keeps it", CVARS.auctionHouseDurationDropdown, "3")
check("and drawn picked", sell.durations[3]:GetChecked() and not sell.durations[2]:GetChecked())
lint("Selling, Linen picked", p)
DUMPS["sell"] = DUMP(UIParent)
CLICK(sell.post)
call("Post sends it at that price", LAST("PostCommodity"), 0, 1, 3, 25, 95)
eq("and says so", sell.status:GetText(), "Posting...")
FIRE("AUCTION_HOUSE_AUCTION_CREATED", 2)
check("the game's answer: posted", sell.status:GetText():find("Posted"), sell.status:GetText())
ADVANCE(1)
eq("and the auctions are looked up once more", asked(), searches + 2)
SERVE()
-- All of a thing posted: it leaves the bags, the form empties and still says what became of it.
local keep = BAGS[1][1]
BAGS[1][1] = nil
W:SetPostItem(BAGSLOT(0, 3))
eq("the sword picked", sell.name:GetText(), "Heavy Sword")
local posts0 = COUNT("PostItem")
CLICK(sell.post)
eq("while the auction house is busy with the question, nothing is posted, as with the game's own button", COUNT("PostItem"), posts0)
check("and the page says why", sell.status:GetText():find("busy"), sell.status:GetText())
check("the game's own question about the sword is answered", SERVE())
CLICK(sell.post)
eq("then it posts", COUNT("PostItem"), posts0 + 1)
BAGS[0][3] = nil
FIRE("AUCTION_HOUSE_AUCTION_CREATED", 3)
FIRE("BAG_UPDATE_DELAYED")
check("all of it posted: the form empties", sell.name:GetText() == "" and not sell.post:IsEnabled())
eq("and still says so", sell.status:GetText(), "Posted.")
FILL()
FIRE("BAG_UPDATE_DELAYED")
for _, b in ipairs(sell.slots) do if b.entry and b.entry.id == 2589 and b:IsVisible() then slot = b end end
CLICK(slot)
SERVE()
UNLOCKS, LOCKED = 0, {}
-- A price of your own stays; a click on a line takes that line's price.
TYPE(sell.price.boxes[1], "1")
eq("a price typed in", sell.price:GetAmount(), 10095)
COMMODITY_RESULTS[2589] = { { unitPrice = 80, quantity = 3, numOwnerItems = 0 }, { unitPrice = 95, quantity = 10, numOwnerItems = 0 } }
GAME_ASKS({ itemID = 2589 })
eq("is not replaced by the auctions coming in", sell.price:GetAmount(), 10095)
check("no line is marked then", not sell.list.rows[1].selected and not sell.list.rows[2].selected)
CLICK(sell.list.rows[2])
eq("a click on a line takes its price", sell.price:GetAmount(), 95)
CLICK(sell.list.rows[1])
eq("the cheapest line", sell.price:GetAmount(), 80)
NEEDS = true
CLICK(sell.post)
eq("the game asks first: the button says so", sell.post:GetText(), "Post anyway")
local confirms = COUNT("ConfirmPostCommodity")
CLICK(sell.post)
eq("a second click posts it", COUNT("ConfirmPostCommodity"), confirms + 1)
eq("the button is back", sell.post:GetText(), "Create Auction")
NEEDS = false
TYPE(sell.qty, "0")
check("nothing to post: Post waits", not sell.post:IsEnabled())
CLICK(sell.max)
eq("Max puts all of it back", sell.qty:GetText(), "25")
-- The game refuses a post (it shows the reason itself): the page stops waiting.
CLICK(sell.post)
eq("a post sent", sell.status:GetText(), "Posting...")
FIRE("AUCTION_HOUSE_SHOW_ERROR", 2)
check("the game's refusal is said", sell.status:GetText():find("Not posted"), sell.status:GetText())
FIRE("AUCTION_HOUSE_SHOW_ERROR", 2)
check("an error of the auction house's about something else changes nothing", sell.status:GetText():find("Not posted"))
-- No gold for the deposit: nothing is sent, as with the game's own button.
MONEY = 10
local sent = COUNT("PostCommodity")
CLICK(sell.post)
eq("no gold for the deposit: nothing is sent", COUNT("PostCommodity"), sent)
check("and the page says so", sell.status:GetText():find("deposit"), sell.status:GetText())
MONEY = 123456
-- A right-click on something in the bags (the game then opens its own selling page with it): Grimoire's page stays,
-- with the thing picked, and the item is not left locked.
searches = asked()
W:SetPostItem(BAGSLOT(1, 1))
check("after a right-click in the bags Grimoire's Selling page is still up", p:IsShown() and ns.AuctionPageShown("sell"))
eq("with the thing picked", sell.name:GetText(), "Wool Cloth")
check("the item is not left locked in the bag", UNLOCKS == 1 and not LOCKED["1:1"])
check("the game's tabs are unpicked again", W.BuyTab:IsEnabled() and W.SellTab:IsEnabled())
check("and Grimoire's is picked", tab.selected)
eq("the game's own selling page has asked about it: Grimoire asks nothing while that is unanswered", asked(), searches)
check("and says it is looking", sell.note:IsVisible() and sell.note:GetText() == "Looking it up...", sell.note:GetText())
COMMODITY_RESULTS[2592] = { { unitPrice = 410, quantity = 5, numOwnerItems = 0 } }
check("the answer to the game's own question comes", SERVE())
eq("and serves Grimoire's page", sell.price:GetAmount(), 410)
eq("no second question goes out", asked(), searches)
W:SetPostItem(BAGSLOT(0, 1))
COMMODITY_RESULTS[2589] = { { unitPrice = 77, quantity = 3, numOwnerItems = 0 } }
SERVE()
eq("Linen by a right-click: the game's answer serves again", sell.price:GetAmount(), 77)
eq("and still no question of Grimoire's", asked(), searches)
W:SetPostItem(BAGSLOT(0, 4))
check("a thing the auction house does not take changes nothing", p:IsShown() and sell.name:GetText() == "Linen Cloth")
-- An item dropped on the form.
CURSOR = { 0, 3 }
RUN(sell.slot, "OnReceiveDrag")
eq("an item dropped on the form is picked", sell.name:GetText(), "Heavy Sword")
eq("and put back in the bag", CURSOR, nil)
ITEM_RESULTS[7000] = { { buyoutAmount = 16000, quantity = 2, containsOwnerItem = false, itemKey = { itemID = 7000, itemLevel = 30 } } }
call("the sword is asked about with the game's selling question", LAST("SendSellSearchQuery"), 7000)
check("which the auction house answers", SERVE())
eq("an item's price: the buyout of one, though two are listed on the line", sell.price:GetAmount(), 16000)
check("its item level is shown", sell.heads[3].Text:GetText() == "Item Level" and sell.list.rows[1].level:GetText() == "30", sell.list.rows[1].level:GetText())
lint("Selling, the sword picked", p)
CLICK(sell.slot)
eq("a click on the form's slot empties it", sell.name:GetText(), "")
check("and Post waits", not sell.post:IsEnabled())
-- The game's tabs put the game's page back.
CLICK(W.SellTab)
check("the tab of the game's page under the panel takes a click", not p:IsShown())
check("and is drawn picked again, the others not", not W.SellTab:IsEnabled() and W.BuyTab:IsEnabled())
check("the game gets its warning back", W:IsEventRegistered("AUCTION_HOUSE_POST_WARNING"))
check("Grimoire's tab no longer shows open", not tab.selected and tab:IsEnabled())
x, y = W.PostButton:GetCenter()
eq("the game's own button is in reach again", TOPMOST(x, y), W.PostButton)
UNLOCKS = 0
W:SetPostItem(BAGSLOT(1, 1))
check("with the game's own page up, a right-click in the bags is left to the game", not p:IsShown() and UNLOCKS == 0 and LOCKED["1:1"])
ns.db.ahTab = false
ns.UpdateAuctionTab()
check("turned off in Options, the tabs go", not tab:IsVisible())
ns.db.ahTab = true
ns.UpdateAuctionTab()
check("and come back", tab:IsVisible())

-- Shopping: a search by name. ----------------------------------------------------------------------------------------
MONEY = 123456
-- The bags are clicked meanwhile (raised over the auction window), then a tab of Grimoire's (the window raised over
-- the bags again, far higher than when the panel was built): a page built only now still stands over the panel.
CLICK(bags)
local raisedFrom = W:GetFrameLevel()
check("the bags were raised over the auction window and all it holds", bags:GetFrameLevel() > W.NineSlice:GetFrameLevel(), bags:GetFrameLevel())
go("shop")
check("the click on Grimoire's tab raised the window over the bags again", W:GetFrameLevel() > raisedFrom + 100, W:GetFrameLevel())
check("the Shopping page opens", p:IsShown() and ns.AuctionPageShown("shop"))
check("the panel's pieces went up with the window", p.body:GetFrameLevel() == W:GetFrameLevel() + 30 and p.head:GetFrameLevel() == W.PortraitContainer:GetFrameLevel() - 20, p.body:GetFrameLevel())
if not CROWDED then check("its tab is the one picked", tabShop.selected and not tabSell.selected) end
local shop
for _, f in ipairs(ALL) do if f.search and f.buy and f.recent then shop = f end end
check("the page is built", shop ~= nil)
lint("Shopping, before a search", p)
local function enter(text) TYPE(shop.search, text) ENTER(shop.search) end
AH = {}
READY = false
enter("linen")
eq("no search while the game is busy", COUNT("SendBrowseQuery"), 0)
READY = true
FIRE("AUCTION_HOUSE_THROTTLED_SYSTEM_READY")
call("then it goes, by name, with every quality ticked", LAST("SendBrowseQuery"), "linen", 7)
eq("the search is kept", A.Recent()[1], "linen")
check("and listed on the left", shop.recent.rows[1]:IsVisible() and shop.recent.rows[1].label:GetText() == "linen")
BROWSE = {
	{ itemKey = { itemID = 2589, itemLevel = 0, itemSuffix = 0, battlePetSpeciesID = 0 }, minPrice = 90, totalQuantity = 64 },
	{ itemKey = { itemID = 7000, itemLevel = 30, itemSuffix = 0, battlePetSpeciesID = 0 }, minPrice = 16000, totalQuantity = 2 },
	{ itemKey = { itemID = 4444, itemLevel = 0, itemSuffix = 0, battlePetSpeciesID = 0 }, minPrice = 500, totalQuantity = 1 },
	{ itemKey = { itemID = 9999, itemLevel = 0, itemSuffix = 0, battlePetSpeciesID = 5 }, minPrice = 500, totalQuantity = 1 },
}
FIRE("AUCTION_HOUSE_BROWSE_RESULTS_UPDATED")
eq("what it found, battle pets left out", #A.found, 3)
eq("named by the auction house", A.found[1].name, "Linen Cloth")
check("a commodity is known as one", A.found[1].commodity == true and A.found[2].commodity == false)
eq("tooltip prices follow", A.Price(7000), 16000)
local found = shop.found.rows
check("the lines are drawn", found[1] and found[1]:IsVisible() and found[1].entry.id == 2589 and found[1].price.amount == 90, found[1] and found[1].price.amount)
eq("with how many are on sale", found[1].qty:GetText(), "64")
-- A thing the game has not loaded yet is not looked up: how it is bought is not known.
searches = COUNT("SendSearchQuery")
CLICK(found[3])
eq("an item still loading: no look-up", COUNT("SendSearchQuery"), searches)
check("and the page says so", shop.status:GetText():find("still loading"), shop.status:GetText())

-- A commodity: by quantity, at the game's quote.
COMMODITY_RESULTS[2589] = { { unitPrice = 95, quantity = 10, numOwnerItems = 0 }, { unitPrice = 90, quantity = 4, numOwnerItems = 0 }, { unitPrice = 120, quantity = 50, numOwnerItems = 0 } }
CLICK(found[1])
call("picking it looks its auctions up, to buy", LAST("SendSearchQuery"), 2589)
check("the auction house answers", SERVE())
local offers = shop.auctions.rows
check("its auctions are listed, cheapest first", offers[1]:IsVisible() and offers[1].price.amount == 90 and offers[2].price.amount == 95, offers[1].price.amount)
eq("one to start with", shop.qty:GetText(), "1")
check("Buy is ready", shop.buy:IsEnabled())
TYPE(shop.qty, "12")
check("the cost of the twelve cheapest", shop.cost:GetText():find("12 for about\n$1120", 1, true), shop.cost:GetText())
eq("12 of the cheapest: 4 at 90 and 8 at 95", (A.Cost(A.rows, 12)), 1120)
lint("Shopping, Linen picked", p)
DUMPS["shop"] = DUMP(UIParent)
TYPE(shop.qty, "100")
check("more than is on sale: no Buy", not shop.buy:IsEnabled() and shop.cost:GetText():find("Only 64"), shop.cost:GetText())
TYPE(shop.qty, "12")
CLICK(shop.buy)
call("the first click asks the game for its price", LAST("StartCommoditiesPurchase"), 2589, 12)
eq("and buys nothing", COUNT("ConfirmCommoditiesPurchase"), 0)
FIRE("COMMODITY_PRICE_UPDATED", 94, 1128)
eq("the button asks to confirm", shop.buy:GetText(), "Confirm")
check("the game's price is shown", shop.cost:GetText():find("$1128", 1, true), shop.cost:GetText())
CLICK(shop.buy)
call("the second click pays it", LAST("ConfirmCommoditiesPurchase"), 2589, 12)
eq("the button is back", shop.buy:GetText(), "Buy")
searches = COUNT("SendSearchQuery")
FIRE("COMMODITY_PURCHASE_SUCCEEDED")
check("the game's answer: bought", shop.status:GetText():find("Bought"), shop.status:GetText())
ADVANCE(3)
check("and its auctions are looked up again", COUNT("SendSearchQuery") > searches)
SERVE()
-- A quote dropped: a new quantity forgets it and tells the game.
CLICK(shop.buy)
FIRE("COMMODITY_PRICE_UPDATED", 90, 90)
local drops = COUNT("CancelCommoditiesPurchase")
TYPE(shop.qty, "3")
eq("a new quantity drops the quote", shop.buy:GetText(), "Buy")
check("and the game is told", COUNT("CancelCommoditiesPurchase") > drops)
confirms = COUNT("ConfirmCommoditiesPurchase")
-- No price from the game.
CLICK(shop.buy)
FIRE("COMMODITY_PRICE_UNAVAILABLE")
eq("no price: nothing to confirm", shop.buy:GetText(), "Buy")
eq("and nothing bought", COUNT("ConfirmCommoditiesPurchase"), confirms)
-- Not enough gold.
MONEY = 100
TYPE(shop.qty, "12")
check("more than you have: no Buy", not shop.buy:IsEnabled() and shop.cost:GetText():find("more than you have"), shop.cost:GetText())
MONEY = 123456
ADVANCE(3)
check("the look at the auctions after the price that did not come is answered", SERVE())
while ASKED do SERVE() end
check("and the auction house is free again", READY)

-- An item: one auction, at its buyout, in two clicks.
ITEM_RESULTS[7000] = {
	{ buyoutAmount = 16000, quantity = 1, auctionID = 501, containsOwnerItem = false, itemKey = { itemID = 7000, itemLevel = 30 } },
	{ buyoutAmount = 16500, quantity = 1, auctionID = 502, containsOwnerItem = true, itemKey = { itemID = 7000, itemLevel = 30 } },
	{ buyoutAmount = 17000, quantity = 1, auctionID = 503, containsOwnerItem = false, itemKey = { itemID = 7000, itemLevel = 30 } },
	{ bidAmount = 9000, quantity = 1, auctionID = 504, containsOwnerItem = false, itemKey = { itemID = 7000, itemLevel = 30 } },
}
CLICK(found[2])
call("the sword is looked up", LAST("SendSearchQuery"), 7000)
eq("under the key the search listed it with", ASKED.key.itemLevel, 30)
check("the auction house answers", SERVE())
check("the cheapest buyout is picked", offers[1].selected and shop.cost:GetText():find("$16000", 1, true), shop.cost:GetText())
check("no quantity for an item", not shop.qty:IsVisible())
lint("Shopping, the sword picked", p)
CLICK(shop.buy)
eq("the first click only asks", COUNT("PlaceBid"), 0)
eq("the button asks to confirm", shop.buy:GetText(), "Confirm")
check("with the price beside it", shop.status:GetText():find("$16000", 1, true), shop.status:GetText())
CLICK(offers[3])
eq("another auction picked: the first is forgotten", shop.buy:GetText(), "Buy")
CLICK(shop.buy)
CLICK(shop.buy)
call("two clicks buy that auction at its buyout", LAST("PlaceBid"), 503, 17000)
FIRE("AUCTION_HOUSE_SHOW_ERROR", 5)
check("the auction gone meanwhile: the game's error ends the wait", shop.status:GetText():find("Not bought"), shop.status:GetText())
ADVANCE(3)
while ASKED do SERVE() end
local bids = COUNT("PlaceBid")
CLICK(offers[2])
check("an auction of yours cannot be bought", not shop.buy:IsEnabled())
CLICK(offers[4])
check("nor one with no buyout", not shop.buy:IsEnabled())
eq("no bid went out for them", COUNT("PlaceBid"), bids)
MONEY = 16100
CLICK(offers[3])
check("an auction dearer than your gold: no Buy", not shop.buy:IsEnabled())
MONEY = 123456

-- The exact name, a search forgotten, more results.
check("the exact name is in the Filter menu, not beside the scan's label", shop.exact == nil)
CLICK(shop.filter)
MENU_PICK("Exact name")
eq("it counts as a filter set", shop.filter:GetText(), "Filter (1)")
CLOSE_MENUS()
enter("Linen Cloth")
call("an exact search adds its filter", LAST("SendBrowseQuery"), "Linen Cloth", 8)
CLICK(shop.filter)
MENU_PICK("Exact name")
CLOSE_MENUS()
eq("unticked again", shop.filter:GetText(), "Filter")
eq("the newest search first", A.Recent()[1], "Linen Cloth")
CLICK(shop.recent.rows[1], "RightButton")
eq("a right-click forgets a search", A.Recent()[1], "linen")
enter("LINEN")
eq("the same search again, however typed, is kept once", #A.Recent(), 1)
CLICK(shop.recent.rows[1])
call("a click on a search of before searches again", LAST("SendBrowseQuery"), "LINEN", 7)
FULL = false
FIRE("AUCTION_HOUSE_BROWSE_RESULTS_UPDATED")
check("a long list offers More", shop.more:IsVisible())
CLICK(shop.more)
eq("More asks for the next part", COUNT("RequestMoreBrowseResults"), 1)
FULL = true
-- The game's categories, a level range, the filters and the order.
local function cat(name, parent, filters)
	local c = { name = name, parent = parent, filters = filters }
	if parent then parent.subCategories = parent.subCategories or {} table.insert(parent.subCategories, c) end
	return c
end
local weapons = cat("Weapons", nil, { { classID = 2 } })
cat("One-Handed Axes", weapons, { { classID = 2, subClassID = 0 } })
local armor = cat("Armor", nil, { { classID = 4 } })
local cloth = cat("Cloth", armor, { { classID = 4, subClassID = 1 } })
local chest = cat("Chest", cloth, { { classID = 4, subClassID = 1, inventoryType = 5 } })
cat("Deeper Still", chest, { { classID = 4 } })
local token = cat("WoW Token")
token.flags = { WOW_TOKEN_FLAG = true }
local carved = cat("Runecarving", nil, { { classID = 4 } })
carved.implicitFilter = Enum.AuctionHouseFilter.Runecarving
AuctionCategories = { weapons, armor, token, carved }
go("sell")
go("shop")
local function catNames() local t = {} for _, r in ipairs(shop.categories.rows) do if r:IsVisible() and r.line then t[#t + 1] = r.line.name end end return table.concat(t, ", ") end
local function catRow(name) for _, r in ipairs(shop.categories.rows) do if r:IsVisible() and r.line and r.line.name == name then return r end end end
local function has(list, v) for _, x in ipairs(list) do if x == v then return true end end return false end
eq("the game's categories on the left, its token left out", catNames(), "Weapons, Armor, Runecarving")
lint("Shopping, the categories listed", p)
TYPE(shop.search, "")
AH = {}
CLICK(catRow("Armor"))
call("a click on a category searches it, with no name", LAST("SendBrowseQuery"), "", 7)
check("with the category's own classes", QUERY.itemClassFilters == armor.filters)
eq("and its own categories open under it", catNames(), "Weapons, Armor, Cloth, Runecarving")
check("it is drawn picked", catRow("Armor").selected and not catRow("Cloth").selected)
eq("nothing is kept among the searches for it", A.Recent()[1], "LINEN")
CLICK(catRow("Cloth"))
eq("one deeper", catNames(), "Weapons, Armor, Cloth, Chest, Runecarving")
check("the question is the deeper one's", QUERY.itemClassFilters == cloth.filters)
CLICK(catRow("Chest"))
eq("the list goes three deep, as the game's", catNames(), "Weapons, Armor, Cloth, Chest, Runecarving")
check("the slot's classes", QUERY.itemClassFilters == chest.filters and QUERY.itemClassFilters[1].inventoryType == 5)
enter("robe")
call("a name is searched inside the category", LAST("SendBrowseQuery"), "robe", 7)
check("still the slot", QUERY.itemClassFilters == chest.filters)
local sent = COUNT("SendBrowseQuery")
CLICK(catRow("Chest"))
check("a second click lets go: back to the one above", QUERY.itemClassFilters == cloth.filters and COUNT("SendBrowseQuery") == sent + 1)
CLICK(catRow("Weapons"))
eq("another category: the first one closes", catNames(), "Weapons, One-Handed Axes, Armor, Runecarving")
CLICK(catRow("Runecarving"))
check("a category that brings a filter of its own", has(QUERY.filters, Enum.AuctionHouseFilter.Runecarving) and #QUERY.filters == 8)
TYPE(shop.search, "")
sent = COUNT("SendBrowseQuery")
CLICK(catRow("Runecarving"))
eq("let go with no name typed: nothing is asked", COUNT("SendBrowseQuery"), sent)
eq("no category is picked", catNames(), "Weapons, Armor, Runecarving")
-- the level range
TYPE(shop.minLevel, "30")
TYPE(shop.maxLevel, "20")
enter("linen")
check("a level range, the smaller number first whichever box it was in", QUERY.minLevel == 20 and QUERY.maxLevel == 30, tostring(QUERY.minLevel) .. "-" .. tostring(QUERY.maxLevel))
check("no category now", #QUERY.itemClassFilters == 0)
TYPE(shop.maxLevel, "")
ENTER(shop.minLevel)
check("one side alone, sent from the level box", QUERY.minLevel == 30 and QUERY.maxLevel == nil and QUERY.searchString == "linen")
TYPE(shop.minLevel, "")
-- the filters
check("no menu yet", MENU == nil)
CLICK(shop.filter)
check("the Filter button opens the game's menu", MENU ~= nil and MENU_OWNER == shop.filter)
MENU_PICK("Usable only")
check("a tick keeps the menu open", MENU ~= nil)
eq("the button counts the filters set", shop.filter:GetText(), "Filter (1)")
MENU_PICK(ns.QualityText(0, "Rarity 0"))
MENU_PICK(ns.QualityText(1, "Rarity 1"))
eq("rarities unticked count as one", shop.filter:GetText(), "Filter (2)")
CLOSE_MENUS()
enter("linen")
check("usable only goes with the search", has(QUERY.filters, Enum.AuctionHouseFilter.UsableOnly))
check("the unticked rarities do not", not has(QUERY.filters, Enum.AuctionHouseFilter.PoorQuality) and not has(QUERY.filters, Enum.AuctionHouseFilter.CommonQuality) and has(QUERY.filters, Enum.AuctionHouseFilter.RareQuality))
eq("five rarities and usable only", #QUERY.filters, 6)
BROWSE = {}
FIRE("AUCTION_HOUSE_BROWSE_RESULTS_UPDATED")
check("nothing found: the filters are named as the reason", shop.foundNote:IsVisible() and shop.foundNote:GetText():find("with these filters"), shop.foundNote:GetText())
CLICK(shop.filter)
MENU_PICK(ns.QualityText(0, "Rarity 0"))
eq("ticked again", shop.filter:GetText(), "Filter (2)")
MENU_PICK("Reset")
check("Reset closes the menu", MENU == nil)
eq("and clears the filters", shop.filter:GetText(), "Filter")
enter("linen")
call("every rarity again", LAST("SendBrowseQuery"), "linen", 7)
-- the order
check("cheapest first to begin with", QUERY.sorts[1].sortOrder == Enum.AuctionHouseSortOrder.Price and QUERY.sorts[1].reverseSort == false and QUERY.sorts[2].sortOrder == Enum.AuctionHouseSortOrder.Name)
check("the arrow is on Price", shop.sorts.price.arrow:IsShown() and not shop.sorts.name.arrow:IsShown())
sent = COUNT("SendBrowseQuery")
CLICK(shop.sorts.name)
check("a click on Name asks again, by name", COUNT("SendBrowseQuery") == sent + 1 and QUERY.searchString == "linen" and QUERY.sorts[1].sortOrder == Enum.AuctionHouseSortOrder.Name and QUERY.sorts[1].reverseSort == false)
check("the arrow moves", shop.sorts.name.arrow:IsShown() and not shop.sorts.price.arrow:IsShown())
CLICK(shop.sorts.name)
check("a second click turns the order round", QUERY.sorts[1].sortOrder == Enum.AuctionHouseSortOrder.Name and QUERY.sorts[1].reverseSort == true)
CLICK(shop.sorts.price)
check("Price: cheapest first again", QUERY.sorts[1].sortOrder == Enum.AuctionHouseSortOrder.Price and QUERY.sorts[1].reverseSort == false)
lint("Shopping, after the filters", p)
BROWSE = {
	{ itemKey = { itemID = 2589, itemLevel = 0, itemSuffix = 0, battlePetSpeciesID = 0 }, minPrice = 90, totalQuantity = 64 },
}
FIRE("AUCTION_HOUSE_BROWSE_RESULTS_UPDATED")

enter("")
check("an empty search is not sent", shop.status:GetText():find("Type a name"), shop.status:GetText())
CLICK(shop.find)
check("nor by the Search button", shop.status:GetText():find("Type a name"))
-- A Shift-click on an item while the page is up: its name goes into the search box and the search runs. No cursor is
-- needed in the box, as in the game's own window.
do
	local sent = COUNT("SendBrowseQuery")
	shop.search:ClearFocus()
	TYPE(shop.search, "")
	-- the game's Buy page under ours, as when the window opens (the field alone: nothing of the game's is called)
	local under = AuctionHouseFrame.displayMode
	AuctionHouseFrame.displayMode = "Buy"
	eq("the game took the link (its own hidden box)", SHIFT_CLICK(LINKS[2592], true), true)
	eq("a Shift-clicked item's name goes into the search box, with no cursor in it", shop.search:GetText(), "Wool Cloth")
	eq("and the search runs", COUNT("SendBrowseQuery"), sent + 1)
	eq("for that name", QUERY.searchString, "Wool Cloth")
	check("no stack-split box", not StackSplitFrame:IsShown())
	-- with the cursor in the box: the same
	shop.search:SetFocus()
	SHIFT_CLICK(LINKS[2589], true)
	eq("with the cursor in the box too", shop.search:GetText(), "Linen Cloth")
	eq("searched", QUERY.searchString, "Linen Cloth")
	check("the box lets go of the cursor, as after Enter", not shop.search:HasFocus())
	-- another add-on's bag, by the function's older name
	SHIFT_CLICK(LINKS[7000], false, true)
	eq("by the function's older name too", shop.search:GetText(), "Heavy Sword")
	eq("once", COUNT("SendBrowseQuery"), sent + 3)
	-- the filters stay: the search is the page's own
	check("the search keeps the page's filters", type(QUERY.filters) == "table" and QUERY.sorts ~= nil)
	-- an open chat box keeps the link
	CHATBOX = CreateFrame("EditBox", nil, UIParent)
	SHIFT_CLICK(LINKS[2592], true)
	eq("a chat box that is open keeps the link", CHAT_TEXT, LINKS[2592])
	eq("and the search box is left alone", shop.search:GetText(), "Heavy Sword")
	eq("no search", COUNT("SendBrowseQuery"), sent + 3)
	CHATBOX = nil
	-- another box with the cursor (a macro's text): not ours either
	local other = CreateFrame("EditBox", nil, UIParent)
	other:SetFocus()
	SHIFT_CLICK(LINKS[2592], false)
	eq("another box with the cursor keeps it", shop.search:GetText(), "Heavy Sword")
	other:ClearFocus()
	-- one of the page's own boxes with the cursor is no reason to refuse
	shop.minLevel:SetFocus()
	SHIFT_CLICK(LINKS[2592], false)
	eq("the level box with the cursor does not stop it", shop.search:GetText(), "Wool Cloth")
	shop.minLevel:ClearFocus()
	-- what is not an item is left alone
	SHIFT_CLICK("|cff71d5ff|Hspell:133|h[Fireball]|h|r", false)
	eq("a spell's link is not searched", shop.search:GetText(), "Wool Cloth")
	SHIFT_CLICK(nil, false)
	SHIFT_CLICK(42, false)
	eq("nor nothing at all", shop.search:GetText(), "Wool Cloth")
	-- under the game's Sell page nobody takes the link, and the game opens its stack-split box: closed again
	AuctionHouseFrame.displayMode = "Sell"
	local before = COUNT("SendBrowseQuery")
	eq("under the game's Sell page the game does not take it", SHIFT_CLICK(LINKS[2589], true), false)
	eq("ours does", shop.search:GetText(), "Linen Cloth")
	eq("and searches", COUNT("SendBrowseQuery"), before + 1)
	check("the game's stack-split box opened", StackSplitFrame:IsShown())
	ADVANCE(0.05, 0.05)
	check("and is closed again", not StackSplitFrame:IsShown())
	-- a split box the player had open already is not ours to close
	StackSplitFrame:Show()
	SHIFT_CLICK(LINKS[2592], false)
	ADVANCE(0.05, 0.05)
	check("a split box that was open before stays", StackSplitFrame:IsShown())
	StackSplitFrame:Hide()
	AuctionHouseFrame.displayMode = "Buy"
	-- on another page of Grimoire's, or with the game's own page up, nothing of ours moves
	TYPE(shop.search, "kept")
	ns.OpenAuctionPage("sell")
	SHIFT_CLICK(LINKS[2592], true)
	ns.OpenAuctionPage("shop")
	eq("not while the Selling page is up", shop.search:GetText(), "kept")
	ADVANCE(0.05, 0.05)
	StackSplitFrame:Hide()
	TYPE(shop.search, "")
	AuctionHouseFrame.displayMode = under
end
-- No answer: the page says so instead of waiting for ever.
enter("wool")
ADVANCE(9)
check("an unanswered search says so", A.shopNote and A.shopNote:find("did not answer"), A.shopNote)

-- Cancelling: your auctions, the ones undercut, one cancellation a click. ---------------------------------------------------
AH = {}
OWNED = {
	-- A commodity's buyout is its price per unit, as the game gives it; 904 gives a total instead, which the check settles.
	{ auctionID = 901, itemKey = { itemID = 2589, itemLevel = 0, itemSuffix = 0 }, quantity = 10, buyoutAmount = 100, timeLeftSeconds = 7200, status = 0 },
	{ auctionID = 902, itemKey = { itemID = 7000, itemLevel = 30, itemSuffix = 0 }, quantity = 1, buyoutAmount = 20000, timeLeftSeconds = 3600, status = 0 },
	{ auctionID = 903, itemKey = { itemID = 2592, itemLevel = 0, itemSuffix = 0 }, quantity = 5, buyoutAmount = 400, status = 1 },
	{ auctionID = 904, itemKey = { itemID = 2318, itemLevel = 0, itemSuffix = 0 }, quantity = 3, buyoutAmount = 300, timeLeftSeconds = 90000, status = 0 },
	{ auctionID = 905, itemKey = { itemID = 2589, itemLevel = 0, itemSuffix = 0 }, quantity = 5, buyoutAmount = 90, timeLeftSeconds = 600, status = 0 },
}
go("cancel")
check("the Cancelling page opens", ns.AuctionPageShown("cancel"))
eq("opening it asks for your auctions, once", COUNT("QueryOwnedAuctions"), 1)
local can
for _, f in ipairs(ALL) do if f.cut and f.check and f.refresh then can = f end end
check("the page is built", can ~= nil)
FIRE("OWNED_AUCTIONS_UPDATED")
eq("five auctions", #A.mine, 5)
eq("by name, the sold one last", A.mine[1].name .. "/" .. A.mine[5].name, "Heavy Sword/Wool Cloth")
check("the sold one is marked", A.mine[5].sold and A.Standing(A.mine[5]) == "sold")
eq("a commodity's price per unit, as the game gives it", A.mine[3].unit, 90)
eq("an item's is its buyout", A.mine[1].unit, 20000)
eq("not checked yet", A.Standing(A.mine[1]), nil)
check("nothing to cancel before the prices are checked", not can.cut:IsEnabled())
check("nor before a line is picked", not can.one:IsEnabled())
local mine = can.list.rows
check("the lines are drawn", mine[1] and mine[1].name:GetText() and mine[1].name:GetText():find("Heavy Sword"), mine[1] and mine[1].name:GetText())
eq("with the time left", mine[1].left:GetText(), "1h 00m")
-- Check prices: one question per thing, each after the answer to the one before.
CLICK(can.check)
eq("the first question", COUNT("SendSearchQuery"), 1)
call("is for the sword", LAST("SendSearchQuery"), 7000)
eq("with your own auctions apart, as the game's Auctions page asks", ASKED.separate, true)
eq("sorted as the game sorts an item's auctions", table.concat(ASKED.sorts, ","), "4,3")
ITEM_RESULTS[7000] = { { buyoutAmount = 18000, quantity = 2, auctionID = 601, containsOwnerItem = false }, { buyoutAmount = 20000, quantity = 1, auctionID = 902, containsOwnerItem = true } }
check("the auction house answers", SERVE())
call("then the leather", LAST("SendSearchQuery"), 2318)
eq("a commodity: no sort", #ASKED.sorts, 0)
COMMODITY_RESULTS[2318] = { { unitPrice = 100, quantity = 3, numOwnerItems = 3 }, { unitPrice = 120, quantity = 9, numOwnerItems = 0 } }
check("answered too", SERVE())
call("then the linen, asked once for both auctions", LAST("SendSearchQuery"), 2589)
eq("three questions for five auctions", COUNT("SendSearchQuery"), 3)
COMMODITY_RESULTS[2589] = { { unitPrice = 95, quantity = 4, numOwnerItems = 0 }, { unitPrice = 90, quantity = 5, numOwnerItems = 5 }, { unitPrice = 100, quantity = 10, numOwnerItems = 10 } }
check("and the last", SERVE())
check("the check is over", not (A.Checking()))
local function standing(id) for _, r in ipairs(A.mine) do if r.id == id then return A.Standing(r) end end end
local function standingAt(id) for _, r in ipairs(A.mine) do if r.id == id then return select(2, A.Standing(r)) end end end
eq("the sword is undercut", standing(902), "undercut")
eq("by one item's price, though two are listed on that line", standingAt(902), 18000)
eq("the leather is the lowest", standing(904), "lowest")
local leatherUnit
for _, r in ipairs(A.mine) do if r.id == 904 then leatherUnit = r.unit end end
eq("its price per unit is read off the market's list where the game gave a total", leatherUnit, 100)
eq("the linen at 100 is undercut by 95", standing(901), "undercut")
eq("the linen at 90 is the lowest", standing(905), "lowest")
eq("two undercut", (A.Undercut()), 2)
eq("the button counts them", can.cut:GetText(), "Cancel undercut (2)")
check("a line says by how much", mine[1].state:GetText() and mine[1].state:GetText():find("$18000", 1, true), mine[1].state:GetText())
lint("Cancelling", p)
DUMPS["cancel"] = DUMP(UIParent)
-- One click, one cancellation.
CLICK(can.cut)
call("the first click cancels the first undercut auction", LAST("CancelAuction"), 902)
eq("and only that one", COUNT("CancelAuction"), 1)
CLICK(can.cut)
call("the next click cancels the next", LAST("CancelAuction"), 901)
FIRE("AUCTION_CANCELED", 902)
FIRE("AUCTION_CANCELED", 901)
eq("the cancelled ones leave the list", #A.mine, 3)
check("nothing left to cancel", not can.cut:IsEnabled() and can.cut:GetText() == "Cancel undercut", can.cut:GetText())
-- The auction picked in the list: an auction with a bid, a fee you cannot pay, a sold one.
local leather
for _, row in ipairs(mine) do if row:IsVisible() and row.auction and row.auction.id == 904 then leather = row end end
CLICK(leather)
check("a click picks a line", leather.selected and can.one:IsEnabled())
NOCANCEL[904] = true
local n = COUNT("CancelAuction")
CLICK(can.one)
eq("an auction with a bid is not cancelled", COUNT("CancelAuction"), n)
check("and the page says why", can.status:GetText():find("bid"), can.status:GetText())
NOCANCEL[904] = nil
CANCELCOST[904] = 999999
CLICK(can.one)
eq("nor one whose fee is more than you have", COUNT("CancelAuction"), n)
CANCELCOST[904] = nil
CLICK(can.one)
call("Cancel auction cancels the one picked", LAST("CancelAuction"), 904)
check("and waits while it is going", not can.one:IsEnabled())
eq("so nothing more is sent", COUNT("CancelAuction"), n + 1)
local sold
for _, row in ipairs(mine) do if row:IsVisible() and row.auction and row.auction.sold then sold = row end end
CLICK(sold)
check("a sold auction cannot be cancelled", not can.one:IsEnabled())
local ok, why = A.Cancel(A.mine[#A.mine])
check("and says why when asked", not ok and why and why:find("over"), why)
-- An answer that never comes does not stop the check.
OWNED = { OWNED[4], OWNED[5] }
FIRE("OWNED_AUCTIONS_UPDATED")
A.market = {}
AH = {}
CLICK(can.check)
LOSE()
ADVANCE(10)
call("an unanswered question is passed over", LAST("SendSearchQuery"), 2589)
SERVE()
check("and the check ends", not (A.Checking()))
eq("the unanswered one stays unchecked", standing(904), nil)
-- Nobody else sells it.
COMMODITY_RESULTS[2589] = { { unitPrice = 90, quantity = 5, numOwnerItems = 5 } }
A.market = {}
CLICK(can.check)
LOSE()
ADVANCE(10)
SERVE()
eq("the only seller", standing(905), "alone")
AH = {}
CLICK(can.refresh)
eq("Refresh asks for your auctions again", COUNT("QueryOwnedAuctions"), 1)

-- The full scan, on every page.
check("the full scan is offered at the top", p.scan:IsVisible() and p.scanInfo:GetText() ~= "")
NOW = NOW + 1000
RUN(p, "OnUpdate", 1)
AH = {}
CLICK(p.scan)
eq("a click starts one", COUNT("ReplicateItems"), 1)
RUN(p, "OnUpdate", 1)
check("and it waits for the game's 15 minutes after", not p.scan:IsEnabled())
-- What stands beside the button: the wait while the game puts its list together, the reading, then the prices' age.
eq("asked for: the wait is counted where the prices' age stood", p.scanInfo:GetText(), "Scanning... 0:00")
ADVANCE(75)
eq("a slow auction house: still scanning, a minute and a quarter on", p.scanInfo:GetText(), "Scanning... 1:15")
check("the button says the game is putting its list together", p.scan.tipBody:find("putting its list together", 1, true) ~= nil, p.scan.tipBody)
REPL = {}
for i = 1, 4500 do REPL[i] = { 1, 100 + i, 80000 + i } end
FIRE("REPLICATE_ITEM_LIST_UPDATE")
ADVANCE(1)
eq("the answer comes: how much of it is read", p.scanInfo:GetText(), "Scanning: 44%")
ADVANCE(3)
eq("read to its end: the prices are of just now", p.scanInfo:GetText(), "Prices: just now")
check("and the button says how many auctions were read", p.scan.tipBody:find("The last one read 4500 auctions, just now.", 1, true) ~= nil, p.scan.tipBody)
-- A scan the game does not answer: said in the place of the prices' age until the next one is allowed.
ADVANCE(901)
check("fifteen minutes on, the button is back", p.scan:IsEnabled() and p.scanInfo:GetText() == "Prices: 15 min ago", p.scanInfo:GetText())
CLICK(p.scan)
ADVANCE(301)
eq("no answer in five minutes: said where the prices' age stood", p.scanInfo:GetText(), "No answer")
check("with why on the button", p.scan.tipBody:find("did not answer in 5 minutes", 1, true) ~= nil and not p.scan:IsEnabled(), p.scan.tipBody)
ADVANCE(600)
check("until the next scan is allowed: then the prices' age again, and the button", p.scan:IsEnabled() and p.scanInfo:GetText() == "Prices: 30 min ago", p.scanInfo:GetText())
REPL = { { 20, 1000, 2589 }, { 1, 15000, 7000 } }
FIRE("REPLICATE_ITEM_LIST_UPDATE")
ADVANCE(1)
eq("the answer comes after all: the prices are of just now", p.scanInfo:GetText(), "Prices: just now")

-- Back to Selling: the pages keep to themselves.
go("sell")
check("Selling again", ns.AuctionPageShown("sell") and sell:IsVisible())
CLICK(W.BuyTab)
check("one of the game's tabs closes the panel from any page", not p:IsShown())
check("no page raised an error", #PRINTS == 0, PRINTS[1])
local function close() W:Hide() FIRE("AUCTION_HOUSE_CLOSED") end
local function reopen() FIRE("AUCTION_HOUSE_SHOW") W:Show() FLUSH() end
close()
eq("closing the auction house forgets the search", #A.found, 0)
-- The window opens again where it was closed: on the game's page, or on Grimoire's.
reopen()
check("closed on one of the game's pages, the window opens on the game's", not p:IsShown())
go("sell")
check("Grimoire's page up", p:IsShown())
close()
check("the window closing takes the panel down", not p:IsVisible())
reopen()
check("closed on a page of Grimoire's, it opens on that page", p:IsVisible() and ns.AuctionPageShown("sell"))
check("with the game's tabs unpicked", W.BuyTab:IsEnabled() and tab.selected)
CLICK(W.AuctionsTab)
close()
reopen()
check("left for one of the game's pages before closing: the game's again", not p:IsShown())
close()
if guide then
	-- Beside another add-on's tab: each closes the other's page, and neither is left drawn picked.
	reopen()
	go("sell")
	check("beside another add-on's tab: Grimoire's page up", p:IsShown() and tabSell.selected)
	check("the other add-on's tab is drawn unpicked with the game's own", guide:IsEnabled())
	CLICK(guide)
	check("the other add-on's tab takes its click and closes Grimoire's panel", not p:IsShown() and not guide:IsEnabled())
	check("Grimoire's tabs are drawn unpicked", not tabSell.selected and tabSell:IsEnabled())
	eq("the click did not move a tab", tabShop:GetLeft(), guide:GetRight() + 3)
	CLICK(tabSell)
	check("Grimoire's tab opens its page again", p:IsShown() and ns.AuctionPageShown("sell"))
	check("and the other add-on's tab is drawn unpicked: it takes the next click", guide:IsEnabled())
	CLICK(W.BuyTab)
	close()
elseif not CROWDED and not PLAIN then
	-- Another add-on that hangs its tab later than Grimoire, just after the window opened: it takes the place after
	-- the last tab of the window's list, where Grimoire's first stands. A moment later Grimoire's three stand after
	-- it. One hung while the window was closed: they stand after it as the window opens.
	reopen()
	ADVANCE(0.5, 0.25)
	local late = NEIGHBOUR_TAB(W, "Guides")
	eq("a tab hung later by another add-on stands where Grimoire's first is", late:GetLeft(), tabShop:GetLeft())
	ADVANCE(1, 0.25)
	eq("a moment later Grimoire's first stands after it", tabShop:GetLeft(), late:GetRight() + 3)
	eq("and the others follow", tabCancel:GetLeft() - tabSell:GetRight(), 3)
	eq("tops level", tabShop:GetTop(), late:GetTop())
	close()
	local later = NEIGHBOUR_TAB(W, "More")
	eq("one more, hung while the window was closed, stands on Grimoire's first", later:GetLeft(), tabShop:GetLeft())
	reopen()
	eq("as the window opens Grimoire's first stands after that one", tabShop:GetLeft(), later:GetRight() + 3)
	check("still inside the window's width", tabCancel:GetRight() < W:GetRight(), tabCancel:GetRight())
	CLICK(tabSell)
	check("and the tabs still take their clicks", p:IsShown() and ns.AuctionPageShown("sell"))
	CLICK(W.BuyTab)
	close()
end
local missing, art = REPORT()
MISSING_REPORT = missing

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
    writeFileSync(path.join(DRAW, `${MODE}-${key}.json`), get(`DUMPS["${key}"]`));
  }
  writeFileSync(path.join(DRAW, `${MODE}-not-acted-out.txt`), get('MISSING_REPORT'));
}
}
