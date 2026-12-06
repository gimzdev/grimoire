-- The Cancelling page of Grimoire's auction panel (UI/AuctionSell.lua): your auctions, each with what it asks per unit
-- and how long it has left. "Check prices" asks the auction house what each thing goes for now and marks the auctions
-- somebody has undercut; "Cancel undercut" takes the first of those down, one for each click, as the game wants a click
-- for every cancellation. AuctionBuy.lua does the asking and the cancelling.
local _, ns = ...
local UI = ns.UI
local A = ns.Auction

local FRESH = 30 -- seconds your auctions stay as read before the page asks again

local page
local note -- what the last click said, until the list changes

local function shown()
	return page ~= nil and ns.AuctionPageShown("cancel")
end

--- "23h", "1h 20m", "12m", "under a minute".
local function span(seconds)
	if not seconds then
		return ""
	end
	seconds = math.max(0, math.floor(seconds))
	if seconds >= 6 * 3600 then
		return math.floor(seconds / 3600) .. "h"
	elseif seconds >= 3600 then
		return string.format("%dh %02dm", math.floor(seconds / 3600), math.floor(seconds % 3600 / 60))
	elseif seconds >= 60 then
		return math.floor(seconds / 60) .. "m"
	end
	return "under a minute"
end

local function standing(row)
	local what, other = A.Standing(row)
	if row.cancelling then
		return ns.Hex(ns.HEX.mist, "cancelling...")
	elseif what == "sold" then
		return ns.Hex(ns.HEX.green, "sold")
	elseif what == "bid" then
		return ns.Hex(ns.HEX.gold, "has a bid")
	elseif what == "undercut" then
		return ns.Hex(ns.HEX.red, "undercut: ") .. ns.Money(other)
	elseif what == "lowest" then
		return ns.Hex(ns.HEX.green, "the lowest")
	elseif what == "alone" then
		return ns.Hex(ns.HEX.green, "the only one")
	end
	return ns.Hex(ns.HEX.fog, "not checked")
end

local function draw()
	local rows = A.mine or {}
	page.list:SetData(rows, true)
	local running, done, total = A.Checking()
	local n, first = A.Undercut()
	page.cut:SetLabel(n > 0 and ("Cancel undercut (" .. n .. ")") or "Cancel undercut")
	page.cut:SetEnabled(first ~= nil)
	page.check:SetEnabled(not running and #rows > 0)
	if running then
		page.status:SetText("Checking prices: " .. done .. " of " .. total .. "...")
	elseif note then
		page.status:SetText(note)
	elseif A.cancelNote then
		page.status:SetText(ns.Hex(ns.HEX.gold, A.cancelNote))
	elseif n > 0 then
		page.status:SetText(ns.Hex(ns.HEX.gold, n .. (n == 1 and " auction is undercut." or " auctions are undercut.")))
	else
		page.status:SetText("")
	end
	if #rows == 0 then
		page.empty:SetText(A.mineAt and "You have nothing on sale." or "Asking the auction house for your auctions...")
	end
	page.empty:SetShown(#rows == 0)
end

local function ask()
	local ok, why = A.Owned()
	if not ok then
		A.cancelNote = why
	end
	draw()
end

local function cancel(row)
	local ok, why = A.Cancel(row)
	if ok then
		note = "Cancelling " .. (row.name or "it") .. "..."
	else
		note = ns.Hex(ns.HEX.red, why or "That auction could not be cancelled.")
	end
	draw()
end

local function itemTip(owner, row)
	if not row then
		return
	end
	GameTooltip:SetOwner(owner, "ANCHOR_RIGHT")
	local ok = false
	if row.link and GameTooltip.SetHyperlink then
		ok = pcall(GameTooltip.SetHyperlink, GameTooltip, row.link)
	end
	if not ok and GameTooltip.SetItemByID then
		ok = pcall(GameTooltip.SetItemByID, GameTooltip, row.itemID)
	end
	if ok then
		GameTooltip:Show()
	else
		GameTooltip:Hide()
	end
end

local function createRow(list)
	local row = UI.Row(list)
	row.icon = UI.Icon(row, 18)
	row.icon:SetPoint("LEFT", 10, 0)
	row.icon:EnableMouse(false)
	row.name = UI.Text(row, 11.5, ns.RGB.white)
	row.name:SetPoint("LEFT", 36, 0)
	row.name:SetWidth(232)
	row.name:SetWordWrap(false)
	row.qty = UI.Text(row, 11.5, ns.RGB.text, { justify = "RIGHT" })
	row.qty:SetPoint("LEFT", 270, 0)
	row.qty:SetWidth(44)
	row.price = UI.Text(row, 11.5, ns.RGB.text, { justify = "RIGHT" })
	row.price:SetPoint("LEFT", 322, 0)
	row.price:SetWidth(112)
	row.left = UI.Text(row, 11.5, ns.RGB.mist, { justify = "RIGHT" })
	row.left:SetPoint("LEFT", 442, 0)
	row.left:SetWidth(70)
	row.state = UI.Text(row, 11.5, ns.RGB.text)
	row.state:SetPoint("LEFT", 528, 0)
	row.state:SetPoint("RIGHT", -84, 0)
	row.state:SetWordWrap(false)
	row.cancel = UI.Button(row, "Cancel", 66, 20, function(self)
		local r = self:GetParent().auction
		if r then
			cancel(r)
		end
	end)
	row.cancel:SetPoint("RIGHT", -8, 0)
	row:HookScript("OnEnter", function(self)
		itemTip(self, self.auction)
	end)
	row:HookScript("OnLeave", function()
		GameTooltip:Hide()
	end)
	return row
end

local function updateRow(row, r)
	row.auction = r
	row.icon:SetIcon(r.icon, r.quality)
	row.name:SetText(ns.QualityText(r.quality or 1, r.name or ("Item " .. tostring(r.itemID))))
	row.qty:SetText(tostring(r.quantity or 1))
	row.price:SetText(r.unit and ns.Money(r.unit) or ns.Hex(ns.HEX.fog, "bid only"))
	row.left:SetText(r.sold and "" or span(r.left))
	row.state:SetText(standing(r))
	local what = A.Standing(r)
	row.cancel:SetShown(not r.sold)
	row.cancel:SetEnabled(not r.cancelling and what ~= "bid")
end

local function head(parent, text, x, width, justify)
	local t = UI.Text(parent, 11, ns.RGB.mist, { justify = justify or "LEFT" })
	t:SetPoint("TOPLEFT", x, -46)
	if width then
		t:SetWidth(width)
	end
	t:SetText(text)
	return t
end

local function build(frame, p)
	page = frame
	local card = UI.Card(frame, 10)
	card:SetPoint("TOPLEFT", p, "TOPLEFT", 8, -44)
	card:SetPoint("BOTTOMRIGHT", p, "BOTTOMRIGHT", -8, 32)

	frame.cut = UI.Button(card, "Cancel undercut", 170, 26, function()
		local _, first = A.Undercut()
		if first then
			cancel(first)
		end
	end, "primary")
	frame.cut.tip = "Takes down the first of your auctions that somebody has undercut. One click, one auction: the game asks a click for each."
	frame.cut:SetPoint("TOPRIGHT", -12, -10)
	frame.check = UI.Button(card, "Check prices", 110, 26, function()
		note = nil
		local ok, why = A.CheckPrices()
		if not ok then
			note = ns.Hex(ns.HEX.gold, why)
		end
		draw()
	end)
	frame.check.tip = "Asks the auction house what each thing you have on sale goes for now, one question for each thing."
	frame.check:SetPoint("RIGHT", frame.cut, "LEFT", -8, 0)
	frame.refresh = UI.Button(card, "Refresh", 84, 26, function()
		note = nil
		A.cancelNote = nil
		ask()
	end)
	frame.refresh:SetPoint("RIGHT", frame.check, "LEFT", -8, 0)
	frame.status = UI.Text(card, 11.5, ns.RGB.mist)
	frame.status:SetPoint("TOPLEFT", 16, -17)
	frame.status:SetPoint("RIGHT", frame.refresh, "LEFT", -12, 0)
	frame.status:SetWordWrap(false)

	head(card, "Your auctions", 44)
	head(card, "Quantity", 278, 44, "RIGHT")
	head(card, "Price per unit", 330, 112, "RIGHT")
	head(card, "Time left", 450, 70, "RIGHT")
	head(card, "Against the market", 536)

	frame.list = UI.List(card, 24, createRow, updateRow)
	frame.list:SetPoint("TOPLEFT", 8, -64)
	frame.list:SetPoint("BOTTOMRIGHT", -8, 8)
	frame.empty = UI.Text(card, 11.5, ns.RGB.fog, { justify = "CENTER" })
	frame.empty:SetPoint("LEFT", 30, 0)
	frame.empty:SetPoint("RIGHT", -30, 0)
end

ns.AddAuctionPage({
	key = "cancel",
	label = "Cancelling",
	order = 30,
	tip = "Your auctions, the ones somebody has undercut, and cancelling them.",
	build = build,
	show = function()
		note = nil
		if not A.mineAt or GetTime() - A.mineAt > FRESH then
			ask()
		else
			draw()
		end
	end,
})

ns.Listen("AUCTION_MINE", function()
	if shown() then
		draw()
	end
end)

-- A new auction of yours, or one sold meanwhile: the list is asked for again when the page next opens.
ns.Listen("AUCTION_POSTED", function()
	A.mineAt = nil
end)
