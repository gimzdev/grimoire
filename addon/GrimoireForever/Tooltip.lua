-- Tooltips, kept short. An item: what a vendor pays, its price on the auction house (Auction.lua) and how often it drops,
-- and for something you can wear its GearScore with its item level. A creature: its three likeliest drops. A player:
-- one line, GearScore and average item level (GearScore.lua).
local _, ns = ...

local function plain(v)
	return v ~= nil and not (issecretvalue and issecretvalue(v))
end

local LABEL = { 0.95, 0.71, 0.25 } -- the labels, in Grimoire's gold
local DROPS_SHOWN = 3

local itemInfo = (C_Item and C_Item.GetItemInfo) or GetItemInfo

-- Whether the game's own tooltip shows the sell price: only when it has drawn it, as a money line (SetTooltipMoney counts
-- those in shownMoneyFrames). The tooltip's data carries a sell price line for every item, but Forever draws it only in
-- some places (at a vendor), and never on a comparison tooltip, so the data alone does not say.
local function showsSellPrice(tooltip)
	if tooltip.isShopping then
		return false
	end
	local shown = tooltip.shownMoneyFrames
	return type(shown) == "number" and shown > 0
end

--- An item's drop rate and the creature it drops from most, from Grimoire's data ("Drop: Name (Zone), 12%").
function ns.DropRate(id)
	local it = ns.items and ns.items[id]
	local source = it and ns.Gear and ns.Gear.Source(it) or (ns.minor and ns.minor[id] and ns.minor[id][4])
	if type(source) ~= "string" then
		return nil
	end
	local who, chance = source:match("^Drop: (.-), ([<%d%.]+%%)$")
	if not who then
		return nil
	end
	return chance, (who:gsub(" %b()$", ""))
end

local function line(tooltip, label, value)
	tooltip:AddDoubleLine(label, value, LABEL[1], LABEL[2], LABEL[3], 1, 1, 1)
end

-- Whether a line of the tooltip speaks of GearScore already: another add-on's line, which Grimoire does not repeat.
local function hasGearScore(tooltip)
	local name = tooltip.GetName and tooltip:GetName()
	local lines = tooltip.NumLines and tooltip:NumLines()
	if not (plain(name) and type(name) == "string" and plain(lines) and type(lines) == "number") then
		return false
	end
	for i = 2, lines do
		local left = _G[name .. "TextLeft" .. i]
		local text = left and left.GetText and left:GetText()
		if plain(text) and type(text) == "string" and text:find("GearScore", 1, true) then
			return true
		end
	end
	return false
end

local function gearScoreOn()
	return ns.GearScore ~= nil and ns.db.tooltipGearScore ~= false
end

local function onItem(tooltip, data)
	if not (ns.db and data) then
		return
	end
	local id = data.id
	if not plain(id) or type(id) ~= "number" then
		return
	end
	if ns.db.tooltipItems then
		local vendor = itemInfo and select(11, itemInfo(id))
		if plain(vendor) and vendor and vendor > 0 and not showsSellPrice(tooltip) then
			line(tooltip, "Vendor", ns.Money(vendor))
		end
		local auction = ns.Auction and ns.Auction.Price(id)
		if auction then
			line(tooltip, "Auction", ns.Money(auction))
		end
		local chance, who = ns.DropRate(id)
		if chance then
			line(tooltip, "Drop rate", chance .. ns.Hex(ns.HEX.fog, "  " .. who))
		end
	end
	-- Something you can wear: its GearScore and item level, on one line.
	if gearScoreOn() and not hasGearScore(tooltip) then
		local link
		if tooltip.GetItem then
			local ok, _, l = pcall(tooltip.GetItem, tooltip)
			link = ok and plain(l) and type(l) == "string" and l or nil
		end
		local score, level, quality = ns.GearScore.Item(link or id)
		if score then
			line(tooltip, "GearScore", ns.GearScore.Text(score, level, quality))
		end
	end
end

-- A player: GearScore and average item level, on one line. Left to another GearScore add-on when one is loaded.
local function onPlayer(tooltip, guid)
	local GS = ns.GearScore
	if GS.Other() or hasGearScore(tooltip) then
		return
	end
	local unit
	if tooltip.GetUnit then
		local ok, _, u = pcall(tooltip.GetUnit, tooltip)
		unit = ok and plain(u) and type(u) == "string" and u or nil
	end
	unit = unit or "mouseover"
	local score, level, quality
	local ok, shown = pcall(UnitGUID, unit)
	if ok and plain(shown) and shown == guid then
		score, level, quality = GS.For(unit)
	else
		score, level, quality = GS.Known(guid)
	end
	if score then
		line(tooltip, "GearScore", GS.Text(score, level, quality))
	end
end

local function onUnit(tooltip, data)
	if not (ns.db and data) then
		return
	end
	local guid = data.guid
	if not plain(guid) or type(guid) ~= "string" then
		return
	end
	local kind, _, _, _, _, npcID = strsplit("-", guid)
	if kind == "Player" then
		if gearScoreOn() and UnitGUID then
			onPlayer(tooltip, guid)
		end
		return
	end
	if not ns.db.tooltipNpcs or (kind ~= "Creature" and kind ~= "Vehicle") then
		return
	end
	local drops = ns.npcDrops and ns.npcDrops[tonumber(npcID or "")]
	if not drops then
		return
	end
	local rows = ns.ParseLoot(drops)
	table.sort(rows, function(a, b)
		return a.chance > b.chance
	end)
	local parts = {}
	for _, row in ipairs(rows) do
		local name, quality = ns.ItemInfo(row.id)
		if name then
			parts[#parts + 1] = ns.QualityText(quality, name) .. " " .. ns.Hex(ns.HEX.mist, ns.Chance(row.chance))
			if #parts == DROPS_SHOWN then
				break
			end
		end
	end
	if #parts > 0 then
		tooltip:AddLine(ns.Hex(ns.HEX.gilt, "Drops  ") .. table.concat(parts, ns.Hex(ns.HEX.fog, ", ")), 1, 1, 1, true)
	end
end

if TooltipDataProcessor and TooltipDataProcessor.AddTooltipPostCall and Enum and Enum.TooltipDataType then
	TooltipDataProcessor.AddTooltipPostCall(Enum.TooltipDataType.Item, function(tooltip, data)
		local ok, err = pcall(onItem, tooltip, data)
		if not ok and ns.debug then
			ns.Print("tooltip error: " .. tostring(err))
		end
	end)
	TooltipDataProcessor.AddTooltipPostCall(Enum.TooltipDataType.Unit, function(tooltip, data)
		local ok, err = pcall(onUnit, tooltip, data)
		if not ok and ns.debug then
			ns.Print("tooltip error: " .. tostring(err))
		end
	end)
end

-- An inspection's answer came in: the tooltip still on that player gets its line. The tooltip is not built again:
-- one line is added to what the game drew.
ns.Listen("GEARSCORE", function(guid)
	local tip = GameTooltip
	if not (ns.db and gearScoreOn() and tip and tip.IsShown and tip:IsShown() and tip.GetUnit and UnitGUID) then
		return
	end
	local ok, _, unit = pcall(tip.GetUnit, tip)
	if not (ok and plain(unit) and type(unit) == "string") then
		return
	end
	local okGuid, shown = pcall(UnitGUID, unit)
	if not (okGuid and plain(shown) and shown == guid) or hasGearScore(tip) then
		return
	end
	local score, level, quality = ns.GearScore.Known(guid)
	if score then
		line(tip, "GearScore", ns.GearScore.Text(score, level, quality))
		if tip.Show then
			pcall(tip.Show, tip)
		end
	end
end)
