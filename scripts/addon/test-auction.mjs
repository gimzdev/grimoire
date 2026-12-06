#!/usr/bin/env node
// Tests the add-on's auction house parts in a Lua VM (fengari) against a fake game: the full scan and the prices it
// keeps (Auction.lua), one item's auctions and the price to ask, the things in your bags the auction house takes,
// posting and the game's "far from the market" question, the short item tooltip (Tooltip.lua), and Grimoire's three
// tabs driven by clicks: Selling (UI/AuctionSell.lua), Shopping (a search by name, buying a commodity at the game's
// quote and an item at its buyout: AuctionBuy.lua, UI/AuctionShop.lua) and Cancelling (your auctions, the ones
// undercut, one cancellation a click: UI/AuctionCancel.lua). The fake auction house keeps the game's rules: auctions
// are numbered from 0, searches wait for the throttle, a price may have to be whole silver, and nothing is bought,
// posted or cancelled but by a call the test can count. The whole test runs twice: alone, where Grimoire shows three
// buttons under the window, and beside Auctionator, where it shows one.
//
//   node scripts/addon/test-auction.mjs
//
// fengari is not one of the site's dependencies: install it next to the repo (npm install --no-save fengari) or point
// FENGARI at a copy.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
let fengari;
for (const p of [process.env.FENGARI, 'fengari', '/tmp/luap/node_modules/fengari', '/tmp/fengari/node_modules/fengari'].filter(Boolean)) {
  try {
    fengari = require(p);
    break;
  } catch {}
}
if (!fengari) {
  console.error('This test needs fengari: npm install --no-save fengari, or FENGARI=/path/to/fengari.');
  process.exit(2);
}
const { lua, lauxlib, lualib, to_luastring } = fengari;
const ADDON = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'addon', 'GrimoireForever');

for (const CROWDED of [false, true]) {
const L = lauxlib.luaL_newstate();
lualib.luaL_openlibs(L);
function run(code, name, args = []) {
  if (lauxlib.luaL_loadbuffer(L, to_luastring(code), null, to_luastring(name)) !== lua.LUA_OK) throw new Error(lua.lua_tojsstring(L, -1));
  for (const a of args) {
    if (a === 'NS') lua.lua_getglobal(L, to_luastring('NS'));
    else lua.lua_pushstring(L, to_luastring(a));
  }
  if (lua.lua_pcall(L, args.length, 0, 0) !== lua.LUA_OK) throw new Error(`${name}: ${lua.lua_tojsstring(L, -1)}`);
}

/* ── The fake game ───────────────────────────────────────────────────────── */

run(`CROWDED = ${CROWDED}`, 'mode');
run(String.raw`
NS = {}
PRINTS = {}
print = function(...) local t = {} for i = 1, select("#", ...) do t[#t + 1] = tostring((select(i, ...))) end PRINTS[#PRINTS + 1] = table.concat(t, " ") end
SlashCmdList = {}
unpack = unpack or table.unpack
strtrim = function(s) return (s:gsub("^%s+", ""):gsub("%s+$", "")) end
function strsplit(sep, s) local out = {} for part in (s .. sep):gmatch("(.-)" .. sep:gsub("%p", "%%%0")) do out[#out + 1] = part end return unpack(out) end
function geterrorhandler() return function(e) error(e, 0) end end

NOW = 1000
function GetTime() return NOW end
time = function() return 1794000000 + math.floor(NOW) end

-- Frames: events, scripts, sizes, text; OnUpdate runs for shown frames as the clock moves.
local events, updates = {}, {}
local function noop() end
Frame = {}
Frame.__index = function(_, k)
	local v = rawget(Frame, k)
	if v ~= nil then return v end
	if type(k) == "string" and k:match("^%u") then return noop end
end
function Frame:RegisterEvent(e) events[e] = events[e] or {} self.reg = self.reg or {} if not self.reg[e] then self.reg[e] = true table.insert(events[e], self) end end
function Frame:UnregisterEvent(e) if self.reg then self.reg[e] = nil end for i, f in ipairs(events[e] or {}) do if f == self then table.remove(events[e], i) break end end end
function Frame:IsEventRegistered(e) return self.reg and self.reg[e] or false end
function Frame:SetScript(k, fn) self.scripts = self.scripts or {} self.scripts[k] = fn if k == "OnUpdate" then updates[#updates + 1] = self end end
function Frame:GetScript(k) return self.scripts and self.scripts[k] end
function Frame:HookScript(k, fn) local old = self:GetScript(k) self:SetScript(k, function(...) if old then old(...) end fn(...) end) end
function Frame:Show() local was = self.shown self.shown = true if not was and self:GetScript("OnShow") then self:GetScript("OnShow")(self) end end
function Frame:Hide() local was = self.shown self.shown = false if was and self:GetScript("OnHide") then self:GetScript("OnHide")(self) end end
function Frame:SetShown(on) if on then self:Show() else self:Hide() end end
function Frame:IsShown() return self.shown end
function Frame:IsVisible() return self.shown end
function Frame:GetParent() return self.parent end
function Frame:GetValue() return 0 end
function Frame:GetThumbTexture() return setmetatable({ shown = true }, Frame) end
function Frame:GetFrameLevel() return 1 end
function Frame:SetSize(w, h) self.width, self.height = w, h end
function Frame:SetWidth(w) self.width = w end
function Frame:GetWidth() return self.width or 0 end
function Frame:SetHeight(h) self.height = h end
function Frame:GetHeight() return self.height or 0 end
function Frame:SetText(t) self.text = t end
function Frame:GetText() return self.text end
function Frame:GetStringWidth() return #(self.text or "") * 6 end
function Frame:GetUnboundedStringWidth() return #(self.text or "") * 6 end
function Frame:GetStringHeight() return self.text and self.text ~= "" and 14 or 0 end
function Frame:SetFont() return true end
function Frame:IsEnabled() return self.enabled ~= false end
function Frame:Enable() self.enabled = true end
function Frame:Disable() self.enabled = false end
function Frame:SetEnabled(on) self.enabled = on and true or false end
function Frame:GetPoint() return "CENTER", nil, "CENTER", 0, 0 end
function Frame:GetVerticalScroll() return 0 end
function Frame:HasFocus() return false end
function Frame:CreateFontString() return setmetatable({ shown = true }, Frame) end
function Frame:CreateTexture() return setmetatable({ shown = true }, Frame) end
function Frame:CreateMaskTexture() return setmetatable({ shown = true }, Frame) end
CREATED = {}
function CreateFrame(_, name, parent) local f = setmetatable({ shown = true, parent = parent }, Frame) if name then _G[name] = f end CREATED[#CREATED + 1] = f return f end
function FIRE(e, ...) local list = {} for i, f in ipairs(events[e] or {}) do list[i] = f end for _, f in ipairs(list) do local h = f:GetScript("OnEvent") if h then h(f, e, ...) end end end
function GetLocale() return "enUS" end
UIParent = CreateFrame("Frame", "UIParent")
UIParent:SetSize(1920, 1080)
GameTooltip = CreateFrame("Frame")

local timers = {}
C_Timer = { After = function(delay, fn) timers[#timers + 1] = { due = NOW + (delay or 0), fn = fn } end }
function FLUSH()
	for _ = 1, 50 do
		local due, rest = {}, {}
		for _, t in ipairs(timers) do if t.due <= NOW then due[#due + 1] = t else rest[#rest + 1] = t end end
		timers = rest
		if #due == 0 then return end
		for _, t in ipairs(due) do t.fn() end
	end
end
function ADVANCE(seconds) for _ = 1, seconds do NOW = NOW + 1 FLUSH() for _, f in ipairs(updates) do local fn = f:GetScript("OnUpdate") if fn and f.shown ~= false then fn(f, 1) end end end end

function hooksecurefunc(a, b, c)
	local t, k, fn = _G, a, b
	if type(a) == "table" then t, k, fn = a, b, c end
	local old = t[k]
	t[k] = function(...) local r = { old(...) } fn(...) return unpack(r) end
end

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
	AuctionHouseSortOrder = { Price = 0, Name = 1 },
	AuctionHouseFilter = { ExactMatch = 3, PoorQuality = 4, CommonQuality = 5, UncommonQuality = 6, RareQuality = 7, EpicQuality = 8, LegendaryQuality = 9, ArtifactQuality = 10 },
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
AH = {}
REPL = {} -- the auctions a full scan reads: { count, buyout, item id }
READY, NEEDS, COPPER = true, false, true
BROWSE = {}
COMMODITY_RESULTS, ITEM_RESULTS = {}, {}
local function slotInfo(loc) return BAGS[loc.bag] and BAGS[loc.bag][loc.slot] end
C_AuctionHouse = {
	SupportsCopperValues = function() return COPPER end,
	ReplicateItems = function() AH[#AH + 1] = { "ReplicateItems" } end,
	GetNumReplicateItems = function() return #REPL end,
	GetReplicateItemInfo = function(i)
		if i < 0 or i >= #REPL then error("GetReplicateItemInfo: no auction " .. i) end
		local a = REPL[i + 1]
		return nil, nil, a[1], 1, true, 1, "", 0, 0, a[2], 0, nil, nil, nil, nil, 0, a[3], true
	end,
	IsThrottledMessageSystemReady = function() return READY end,
	SendSellSearchQuery = function(key) AH[#AH + 1] = { "SendSellSearchQuery", key.itemID } end,
	GetNumCommoditySearchResults = function(id) return #(COMMODITY_RESULTS[id] or {}) end,
	GetCommoditySearchResultInfo = function(id, i) return COMMODITY_RESULTS[id][i] end,
	GetNumItemSearchResults = function(key) return #(ITEM_RESULTS[key.itemID] or {}) end,
	GetItemSearchResultInfo = function(key, i) return ITEM_RESULTS[key.itemID][i] end,
	IsSellItemValid = function(loc) local s = slotInfo(loc) return s ~= nil and not s.noAH and not s.isBound end,
	GetItemKeyFromItem = function(loc) local s = slotInfo(loc) return { itemID = s.itemID, itemLevel = 0, itemSuffix = 0, battlePetSpeciesID = 0 } end,
	MakeItemKey = function(id) return { itemID = id } end,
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
	SendSearchQuery = function(key) AH[#AH + 1] = { "SendSearchQuery", key.itemID } end,
	SendBrowseQuery = function(q) AH[#AH + 1] = { "SendBrowseQuery", q.searchString, #q.filters } end,
	GetItemKeyInfo = function(key) return KEYINFO[key.itemID] end,
	HasFullBrowseResults = function() return FULL end,
	RequestMoreBrowseResults = function() AH[#AH + 1] = { "RequestMoreBrowseResults" } end,
	StartCommoditiesPurchase = function(id, q) AH[#AH + 1] = { "StartCommoditiesPurchase", id, q } end,
	ConfirmCommoditiesPurchase = function(id, q) AH[#AH + 1] = { "ConfirmCommoditiesPurchase", id, q } end,
	CancelCommoditiesPurchase = function() AH[#AH + 1] = { "CancelCommoditiesPurchase" } end,
	PlaceBid = function(id, amount) AH[#AH + 1] = { "PlaceBid", id, amount } end,
	QueryOwnedAuctions = function() AH[#AH + 1] = { "QueryOwnedAuctions" } end,
	GetNumOwnedAuctions = function() return #OWNED end,
	GetOwnedAuctionInfo = function(i) return OWNED[i] end,
	CanCancelAuction = function(id) return not NOCANCEL[id] end,
	GetCancelCost = function(id) return CANCELCOST[id] or 0 end,
	CancelAuction = function(id) AH[#AH + 1] = { "CancelAuction", id } end,
}
KEYINFO = {
	[2589] = { itemName = "Linen Cloth", quality = 1, iconFileID = "icon2589", isCommodity = true },
	[2592] = { itemName = "Wool Cloth", quality = 1, iconFileID = "icon2592", isCommodity = true },
	[2318] = { itemName = "Light Leather", quality = 1, iconFileID = "icon2318", isCommodity = true },
	[7000] = { itemName = "Heavy Sword", quality = 3, iconFileID = "icon7000", isCommodity = false },
}
FULL, OWNED, NOCANCEL, CANCELCOST = true, {}, {}, {}
function LAST(kind) for i = #AH, 1, -1 do if not kind or AH[i][1] == kind then return AH[i] end end end
function COUNT(kind) local n = 0 for _, c in ipairs(AH) do if c[1] == kind then n = n + 1 end end return n end

-- Tooltips: the item and unit post-calls the add-on adds.
POSTCALLS = {}
TooltipDataProcessor = { AddTooltipPostCall = function(kind, fn) POSTCALLS[kind] = fn end }
function TOOLTIP() local t = { lines = {} } function t:AddDoubleLine(a, b) self.lines[#self.lines + 1] = { a, b } end function t:AddLine(a) self.lines[#self.lines + 1] = { a } end return t end
`, 'fake game');

for (const f of ['Core.lua', 'GearScore.lua', 'Tooltip.lua', 'Auction.lua', 'AuctionBuy.lua', 'UI/Widgets.lua', 'UI/AuctionSell.lua', 'UI/AuctionShop.lua', 'UI/AuctionCancel.lua']) {
  run(readFileSync(path.join(ADDON, f), 'utf8'), f, ['GrimoireForever', 'NS']);
}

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
-- No answer (another add-on or character scanned): the scan gives up, the tab says why.
NOW = NOW + 901
check("a scan after 15 minutes starts", A.Scan())
ADVANCE(61)
check("unanswered, it gives up", not A.Scanning())
check("and says why", A.note and A.note:find("did not answer"), A.note)
check("the next one waits again", A.ScanWait() > 0)
eq("prices from the first scan stay", A.Price(2589), 80)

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

-- One item's auctions: the search waits for the game's throttle.
READY = false
A.Lookup(linen)
eq("no search while the game is busy", COUNT("SendSellSearchQuery"), 0)
READY = true
FIRE("AUCTION_HOUSE_THROTTLED_SYSTEM_READY")
call("then the search goes, for Linen", LAST("SendSellSearchQuery"), 2589)
COMMODITY_RESULTS[2589] = { { unitPrice = 95, quantity = 10, numOwnerItems = 0 }, { unitPrice = 90, quantity = 4, numOwnerItems = 0 }, { unitPrice = 120, quantity = 50, numOwnerItems = 0 } }
FIRE("COMMODITY_SEARCH_RESULTS_UPDATED", 2589)
eq("cheapest first", A.rows[1].unit, 90)
eq("the price kept for tooltips", A.Price(2589), 90)
eq("the price to ask: a copper under the cheapest", A.Suggest(2589), 89)
eq("whole-silver prices: a silver under", A.Suggest(2589, { { unit = 200 }, { unit = 300 } }), 100)
eq("yours the cheapest: yours", A.Suggest(2589, { { unit = 150, mine = true }, { unit = 200 } }), 150)
eq("nothing on sale: the price seen last", A.Suggest(2589, {}), 90)
COPPER = false
eq("whole silver only: a silver under, rounded down", A.Suggest(2589, { { unit = 1300 } }), 1200)
eq("never under a silver", A.Fit(40), 100)
COPPER = true
ITEM_RESULTS[7000] = { { buyoutAmount = 16000, quantity = 1, containsOwnerItem = false, itemKey = { itemID = 7000, itemLevel = 30 } }, { bidAmount = 9000, quantity = 1, containsOwnerItem = true, itemKey = { itemID = 7000, itemLevel = 30 } } }
A.Lookup(sword)
FIRE("ITEM_SEARCH_RESULTS_UPDATED", { itemID = 7000, itemLevel = 0, itemSuffix = 0, battlePetSpeciesID = 0 })
eq("items: a buyout first", A.rows[1].buyout, 16000)
eq("a bid-only auction last, with no price per unit", A.rows[2].unit, nil)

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
FIRE("COMMODITY_SEARCH_RESULTS_UPDATED", 2592)
eq("a search in the game's own tab keeps its lowest price", A.Price(2592), 395)
check("and leaves the selling tab's rows alone", A.rows == before)
ITEM_RESULTS[7001] = { { buyoutAmount = 30000, quantity = 1, itemKey = { itemID = 7001, itemLevel = 40 } }, { buyoutAmount = 27000, quantity = 1, itemKey = { itemID = 7001, itemLevel = 40 } } }
FIRE("ITEM_SEARCH_RESULTS_UPDATED", { itemID = 7001, itemLevel = 40, itemSuffix = 0, battlePetSpeciesID = 0 })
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

-- The selling tab, by clicks.
AuctionHouseFrame = CreateFrame("Frame", "AuctionHouseFrame")
AuctionHouseFrame.Tabs = { CreateFrame("Button"), CreateFrame("Button"), CreateFrame("Button") }
AuctionHouseFrame:RegisterEvent("AUCTION_HOUSE_POST_WARNING")
function AuctionHouseFrame:SetDisplayMode(mode) self.mode = mode end
FILL()
COMMODITY_RESULTS[2589] = { { unitPrice = 95, quantity = 10, numOwnerItems = 0 } }
FIRE("AUCTION_HOUSE_SHOW")
FLUSH()
-- The buttons under the auction house's window: one per page alone, one for all beside Auctionator.
local under = {}
for _, f in ipairs(CREATED) do if f.label and f.parent == AuctionHouseFrame and f:GetScript("OnClick") then under[f.label.text] = f under[#under + 1] = f end end
local function click(b, button) b:GetScript("OnClick")(b, button or "LeftButton") end
local tab
if CROWDED then
	eq("beside Auctionator: one button", #under, 1)
	tab = under.Grimoire
	check("named Grimoire", tab and tab:IsShown())
else
	eq("alone: three buttons", #under, 3)
	check("Shopping, Selling and Cancelling", under.Shopping and under.Selling and under.Cancelling)
	tab = under.Selling
end
click(tab)
local p = GrimoireForeverAuction
check("its panel opens", p and p:IsShown())
check("the tab shows it is open", tab.selected)
eq("three pages inside the panel", #p.tabs.tabs, 3)
check("on the Selling page", ns.AuctionPageShown("sell"))
-- Goes to a page: its button under the window, or beside Auctionator the tab inside the panel.
local function go(key, name)
	if CROWDED then
		if not p:IsShown() then click(tab) end
		for _, b in ipairs(p.tabs.tabs) do if b.key == key then click(b) end end
	else
		click(under[name])
	end
end
check("the game's own price warning waits while it is open", not AuctionHouseFrame:IsEventRegistered("AUCTION_HOUSE_POST_WARNING"))
local slot
for _, b in ipairs(p.slots or {}) do if b.entry and b.entry.id == 2589 and b:IsShown() then slot = b end end
check("Linen is in the bag list", slot)
local searches = COUNT("SendSellSearchQuery")
click(slot)
eq("picking it looks it up", COUNT("SendSellSearchQuery"), searches + 1)
FIRE("COMMODITY_SEARCH_RESULTS_UPDATED", 2589)
eq("the price to ask is filled in", (p.copper:GetText()), "94")
eq("no silver", p.silver:GetText(), "")
eq("all of it to post", p.qty:GetText(), "25")
check("Post is ready", p.post:IsEnabled())
check("the auctions are listed", p.rows[1]:IsShown() and p.rows[1].qty.text == "10", p.rows[1].qty.text)
click(p.durations[3])
eq("a duration is kept as the game keeps it", CVARS.auctionHouseDurationDropdown, "3")
click(p.post)
call("Post sends it", LAST("PostCommodity"), 0, 1, 3, 25, 94)
eq("and says so", p.status.text, "Posting...")
FIRE("AUCTION_HOUSE_AUCTION_CREATED", 2)
check("the game's answer: posted", p.status.text and p.status.text:find("Posted"), p.status.text)
ADVANCE(1)
eq("and the auctions are looked up once more", COUNT("SendSellSearchQuery"), searches + 2)
NEEDS = true
click(p.post)
eq("the game asks first: the button says so", p.post.label.text, "Post anyway")
local confirms = COUNT("ConfirmPostCommodity")
click(p.post)
eq("a second click posts it", COUNT("ConfirmPostCommodity"), confirms + 1)
eq("the button is back", p.post.label.text, "Post")
NEEDS = false
p.qty:SetText("0")
p.qty:GetScript("OnTextChanged")(p.qty, true)
check("nothing to post: Post waits", not p.post:IsEnabled())
AuctionHouseFrame:SetDisplayMode("Buy")
check("one of the game's tabs closes the panel", not p:IsShown())
check("and gives the game its warning back", AuctionHouseFrame:IsEventRegistered("AUCTION_HOUSE_POST_WARNING"))
check("the tab no longer shows open", not tab.selected)
ns.db.ahTab = false
ns.UpdateAuctionTab()
check("turned off in Options, the tab goes", not tab:IsShown())
ns.db.ahTab = true
ns.UpdateAuctionTab()
check("and comes back", tab:IsShown())

-- Shopping: a search by name. ----------------------------------------------------------------------------------------
MONEY = 123456
go("shop", "Shopping")
check("the Shopping page opens", p:IsShown() and ns.AuctionPageShown("shop"))
if not CROWDED then check("its button shows it is open", under.Shopping.selected and not under.Selling.selected) end
local shop
for _, f in ipairs(CREATED) do if f.search and f.buy and f.recent then shop = f end end
check("the page is built", shop ~= nil)
shop.list:SetHeight(200)
local function enter(text) shop.search:SetText(text) shop.search:GetScript("OnEnterPressed")(shop.search) end
local function typed(box, text) box:SetText(text) box:GetScript("OnTextChanged")(box, true) end
AH = {}
READY = false
enter("linen")
eq("no search while the game is busy", COUNT("SendBrowseQuery"), 0)
READY = true
FIRE("AUCTION_HOUSE_THROTTLED_SYSTEM_READY")
call("then it goes, by name, with every quality ticked", LAST("SendBrowseQuery"), "linen", 7)
eq("the search is kept", A.Recent()[1], "linen")
check("and listed on the left", shop.recent[1]:IsShown() and shop.recent[1].label.text == "linen")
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
shop.list:Refresh()
local found = shop.list.rows
check("the rows are drawn", found[1] and found[1]:IsShown() and found[1].entry.id == 2589 and found[1].price.text == "$90", found[1] and found[1].price.text)
eq("with how many are on sale", found[1].qty.text, "64")
-- A thing the game has not loaded yet is not looked up: how it is bought is not known.
local searches = COUNT("SendSearchQuery")
click(found[3])
eq("an item still loading: no look-up", COUNT("SendSearchQuery"), searches)
check("and the page says so", shop.status.text and shop.status.text:find("still loading"), shop.status.text)

-- A commodity: by quantity, at the game's quote.
COMMODITY_RESULTS[2589] = { { unitPrice = 95, quantity = 10, numOwnerItems = 0 }, { unitPrice = 90, quantity = 4, numOwnerItems = 0 }, { unitPrice = 120, quantity = 50, numOwnerItems = 0 } }
click(found[1])
call("picking it looks its auctions up, to buy", LAST("SendSearchQuery"), 2589)
FIRE("COMMODITY_SEARCH_RESULTS_UPDATED", 2589)
check("its auctions are listed, cheapest first", shop.rows[1]:IsShown() and shop.rows[1].price.text == "$90" and shop.rows[2].price.text == "$95", shop.rows[1].price.text)
eq("one to start with", shop.qty:GetText(), "1")
check("Buy is ready", shop.buy:IsEnabled())
typed(shop.qty, "12")
check("the cost of the twelve cheapest", shop.cost.text and shop.cost.text:find("12 for about  $1120", 1, true), shop.cost.text)
eq("12 of the cheapest: 4 at 90 and 8 at 95", (A.Cost(A.rows, 12)), 1120)
typed(shop.qty, "100")
check("more than is on sale: no Buy", not shop.buy:IsEnabled() and shop.cost.text:find("Only 64"), shop.cost.text)
typed(shop.qty, "12")
click(shop.buy)
call("the first click asks the game for its price", LAST("StartCommoditiesPurchase"), 2589, 12)
eq("and buys nothing", COUNT("ConfirmCommoditiesPurchase"), 0)
FIRE("COMMODITY_PRICE_UPDATED", 94, 1128)
eq("the button shows the game's price", shop.buy.label.text, "Confirm $1128")
click(shop.buy)
call("the second click pays it", LAST("ConfirmCommoditiesPurchase"), 2589, 12)
eq("the button is back", shop.buy.label.text, "Buy")
searches = COUNT("SendSearchQuery")
FIRE("COMMODITY_PURCHASE_SUCCEEDED")
check("the game's answer: bought", shop.status.text and shop.status.text:find("Bought"), shop.status.text)
ADVANCE(3)
check("and its auctions are looked up again", COUNT("SendSearchQuery") > searches)
FIRE("COMMODITY_SEARCH_RESULTS_UPDATED", 2589)
-- A quote dropped: a new quantity forgets it and tells the game.
click(shop.buy)
FIRE("COMMODITY_PRICE_UPDATED", 90, 90)
local drops = COUNT("CancelCommoditiesPurchase")
typed(shop.qty, "3")
eq("a new quantity drops the quote", shop.buy.label.text, "Buy")
check("and the game is told", COUNT("CancelCommoditiesPurchase") > drops)
local confirms = COUNT("ConfirmCommoditiesPurchase")
-- No price from the game.
click(shop.buy)
FIRE("COMMODITY_PRICE_UNAVAILABLE")
eq("no price: nothing to confirm", shop.buy.label.text, "Buy")
eq("and nothing bought", COUNT("ConfirmCommoditiesPurchase"), confirms)
-- Not enough gold.
MONEY = 100
typed(shop.qty, "12")
check("more than you have: no Buy", not shop.buy:IsEnabled() and shop.cost.text:find("more than you have"), shop.cost.text)
MONEY = 123456

-- An item: one auction, at its buyout, in two clicks.
ITEM_RESULTS[7000] = {
	{ buyoutAmount = 16000, quantity = 1, auctionID = 501, containsOwnerItem = false, itemKey = { itemID = 7000, itemLevel = 30 } },
	{ buyoutAmount = 16500, quantity = 1, auctionID = 502, containsOwnerItem = true, itemKey = { itemID = 7000, itemLevel = 30 } },
	{ buyoutAmount = 17000, quantity = 1, auctionID = 503, containsOwnerItem = false, itemKey = { itemID = 7000, itemLevel = 30 } },
	{ bidAmount = 9000, quantity = 1, auctionID = 504, containsOwnerItem = false, itemKey = { itemID = 7000, itemLevel = 30 } },
}
click(found[2])
call("the sword is looked up", LAST("SendSearchQuery"), 7000)
FIRE("ITEM_SEARCH_RESULTS_UPDATED", { itemID = 7000, itemLevel = 30, itemSuffix = 0, battlePetSpeciesID = 0 })
check("the cheapest buyout is picked", shop.rows[1].selected ~= false and shop.cost.text:find("$16000", 1, true), shop.cost.text)
check("no quantity for an item", not shop.qty:IsShown())
click(shop.buy)
eq("the first click only asks", COUNT("PlaceBid"), 0)
eq("with the price on the button", shop.buy.label.text, "Confirm $16000")
click(shop.rows[3])
eq("another auction picked: the first is forgotten", shop.buy.label.text, "Buy")
click(shop.buy)
click(shop.buy)
call("two clicks buy that auction at its buyout", LAST("PlaceBid"), 503, 17000)
local bids = COUNT("PlaceBid")
click(shop.rows[2])
check("an auction of yours cannot be bought", not shop.buy:IsEnabled())
click(shop.rows[4])
check("nor one with no buyout", not shop.buy:IsEnabled())
eq("no bid went out for them", COUNT("PlaceBid"), bids)
MONEY = 16100
click(shop.rows[3])
check("an auction dearer than your gold: no Buy", not shop.buy:IsEnabled())
MONEY = 123456

-- The exact name, a search forgotten, more results.
click(shop.exact)
enter("Linen Cloth")
call("an exact search adds its filter", LAST("SendBrowseQuery"), "Linen Cloth", 8)
click(shop.exact)
eq("the newest search first", A.Recent()[1], "Linen Cloth")
shop.recent[1]:GetScript("OnClick")(shop.recent[1], "RightButton")
eq("a right-click forgets a search", A.Recent()[1], "linen")
enter("LINEN")
eq("the same search again, however typed, is kept once", #A.Recent(), 1)
FULL = false
FIRE("AUCTION_HOUSE_BROWSE_RESULTS_UPDATED")
check("a long list offers More", shop.more:IsShown())
click(shop.more)
eq("More asks for the next part", COUNT("RequestMoreBrowseResults"), 1)
FULL = true
enter("")
check("an empty search is not sent", shop.status.text and shop.status.text:find("Type a name"), shop.status.text)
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
go("cancel", "Cancelling")
check("the Cancelling page opens", ns.AuctionPageShown("cancel"))
eq("opening it asks for your auctions, once", COUNT("QueryOwnedAuctions"), 1)
local can
for _, f in ipairs(CREATED) do if f.cut and f.check and f.refresh then can = f end end
check("the page is built", can ~= nil)
can.list:SetHeight(300)
FIRE("OWNED_AUCTIONS_UPDATED")
eq("five auctions", #A.mine, 5)
eq("by name, the sold one last", A.mine[1].name .. "/" .. A.mine[5].name, "Heavy Sword/Wool Cloth")
check("the sold one is marked", A.mine[5].sold and A.Standing(A.mine[5]) == "sold")
eq("a commodity's price per unit, as the game gives it", A.mine[3].unit, 90)
eq("an item's is its buyout", A.mine[1].unit, 20000)
eq("not checked yet", A.Standing(A.mine[1]), nil)
check("nothing to cancel before the prices are checked", not can.cut:IsEnabled())
can.list:Refresh()
check("the rows are drawn", can.list.rows[1] and can.list.rows[1].name.text and can.list.rows[1].name.text:find("Heavy Sword"), can.list.rows[1] and can.list.rows[1].name.text)
eq("with the time left", can.list.rows[1].left.text, "1h 00m")
-- Check prices: one question per thing, each after the answer to the one before.
click(can.check)
eq("the first question", COUNT("SendSearchQuery"), 1)
call("is for the sword", LAST("SendSearchQuery"), 7000)
ITEM_RESULTS[7000] = { { buyoutAmount = 18000, quantity = 1, auctionID = 601, containsOwnerItem = false }, { buyoutAmount = 20000, quantity = 1, auctionID = 902, containsOwnerItem = true } }
FIRE("ITEM_SEARCH_RESULTS_UPDATED", { itemID = 7000, itemLevel = 30, itemSuffix = 0, battlePetSpeciesID = 0 })
call("then the leather", LAST("SendSearchQuery"), 2318)
COMMODITY_RESULTS[2318] = { { unitPrice = 100, quantity = 3, numOwnerItems = 3 }, { unitPrice = 120, quantity = 9, numOwnerItems = 0 } }
FIRE("COMMODITY_SEARCH_RESULTS_UPDATED", 2318)
call("then the linen, asked once for both auctions", LAST("SendSearchQuery"), 2589)
eq("three questions for five auctions", COUNT("SendSearchQuery"), 3)
COMMODITY_RESULTS[2589] = { { unitPrice = 95, quantity = 4, numOwnerItems = 0 }, { unitPrice = 90, quantity = 5, numOwnerItems = 5 }, { unitPrice = 100, quantity = 10, numOwnerItems = 10 } }
FIRE("COMMODITY_SEARCH_RESULTS_UPDATED", 2589)
check("the check is over", not (A.Checking()))
local function standing(id) for _, r in ipairs(A.mine) do if r.id == id then return A.Standing(r) end end end
eq("the sword is undercut", standing(902), "undercut")
eq("the leather is the lowest", standing(904), "lowest")
local leatherUnit
for _, r in ipairs(A.mine) do if r.id == 904 then leatherUnit = r.unit end end
eq("its price per unit is read off the market's list where the game gave a total", leatherUnit, 100)
eq("the linen at 100 is undercut by 95", standing(901), "undercut")
eq("the linen at 90 is the lowest", standing(905), "lowest")
eq("two undercut", (A.Undercut()), 2)
eq("the button counts them", can.cut.label.text, "Cancel undercut (2)")
can.list:Refresh()
check("a row says by how much", can.list.rows[1].state.text and can.list.rows[1].state.text:find("$18000", 1, true), can.list.rows[1].state.text)
-- One click, one cancellation.
click(can.cut)
call("the first click cancels the first undercut auction", LAST("CancelAuction"), 902)
eq("and only that one", COUNT("CancelAuction"), 1)
click(can.cut)
call("the next click cancels the next", LAST("CancelAuction"), 901)
FIRE("AUCTION_CANCELED", 902)
FIRE("AUCTION_CANCELED", 901)
eq("the cancelled ones leave the list", #A.mine, 3)
check("nothing left to cancel", not can.cut:IsEnabled() and can.cut.label.text == "Cancel undercut", can.cut.label.text)
-- A row's own Cancel, an auction with a bid, a fee you cannot pay, a sold one.
can.list:Refresh()
local leather
for _, row in ipairs(can.list.rows) do if row.auction and row.auction.id == 904 then leather = row end end
NOCANCEL[904] = true
local n = COUNT("CancelAuction")
click(leather.cancel)
eq("an auction with a bid is not cancelled", COUNT("CancelAuction"), n)
check("and the page says why", can.status.text and can.status.text:find("bid"), can.status.text)
NOCANCEL[904] = nil
CANCELCOST[904] = 999999
click(leather.cancel)
eq("nor one whose fee is more than you have", COUNT("CancelAuction"), n)
CANCELCOST[904] = nil
click(leather.cancel)
call("a row's Cancel cancels that auction", LAST("CancelAuction"), 904)
click(leather.cancel)
eq("a second click while it is going does nothing more", COUNT("CancelAuction"), n + 1)
local ok, why = A.Cancel(A.mine[#A.mine])
check("a sold auction cannot be cancelled", not ok and why and why:find("over"), why)
-- An answer that never comes does not stop the check.
OWNED = { OWNED[4], OWNED[5] }
FIRE("OWNED_AUCTIONS_UPDATED")
A.market = {}
AH = {}
click(can.check)
ADVANCE(10)
call("an unanswered question is passed over", LAST("SendSearchQuery"), 2589)
FIRE("COMMODITY_SEARCH_RESULTS_UPDATED", 2589)
check("and the check ends", not (A.Checking()))
eq("the unanswered one stays unchecked", standing(904), nil)
-- Nobody else sells it.
COMMODITY_RESULTS[2589] = { { unitPrice = 90, quantity = 5, numOwnerItems = 5 } }
A.market = {}
click(can.check)
ADVANCE(10)
FIRE("COMMODITY_SEARCH_RESULTS_UPDATED", 2589)
eq("the only seller", standing(905), "alone")

-- Back to Selling: the pages keep to themselves.
go("sell", "Selling")
check("Selling again", ns.AuctionPageShown("sell") and p.post ~= nil)
AuctionHouseFrame:SetDisplayMode("Buy")
check("one of the game's tabs closes the panel from any page", not p:IsShown())
check("no page raised an error", #PRINTS == 0, PRINTS[1])
FIRE("AUCTION_HOUSE_CLOSED")
eq("closing the auction house forgets the search", #A.found, 0)

if #fails > 0 then
	RESULT = #fails .. " of " .. count .. " checks failed:\n  " .. table.concat(fails, "\n  ")
else
	RESULT = "ok: " .. count .. " checks passed"
end
`, 'tests');

lua.lua_getglobal(L, to_luastring('RESULT'));
const result = lua.lua_tojsstring(L, -1);
console.log(`${CROWDED ? 'beside Auctionator' : 'alone'}: ${result}`);
if (!result.startsWith('ok')) process.exitCode = 1;
}
