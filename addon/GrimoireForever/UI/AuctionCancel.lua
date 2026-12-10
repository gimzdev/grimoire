-- The Cancelling page of Grimoire's auction panel (UI/AuctionSell.lua): your auctions, each with what it asks per unit
-- and how long it has left. "Check prices" asks the auction house what each thing goes for now and marks the auctions
-- somebody has undercut; "Cancel undercut" takes the first of those down, one for each click, as the game wants a click
-- for every cancellation; "Cancel auction" takes down the one picked in the list. AuctionBuy.lua does the asking and
-- the cancelling.
local _, ns = ...
local UI = ns.UI
local K = ns.Kit
local A = ns.Auction

local FRESH = 30 -- seconds your auctions stay as read before the page asks again

local page
local note -- what the last click said, until the list changes
local pickedID -- the auction picked in the list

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

local function pickedRow()
	for _, row in ipairs(A.mine or {}) do
		if row.id == pickedID then
			return row
		end
	end
	return nil
end

local function draw()
	local rows = A.mine or {}
	page.list:SetData(rows, true)
	local running, done, total = A.Checking()
	local n, first = A.Undercut()
	page.cut:SetText(n > 0 and ("Cancel undercut (" .. n .. ")") or "Cancel undercut")
	page.cut:SetEnabled(first ~= nil)
	page.check:SetEnabled(not running and #rows > 0)
	local one = pickedRow()
	page.one:SetEnabled(one ~= nil and not one.sold and not one.cancelling and A.Standing(one) ~= "bid")
	local text, r, g, b = "", 1, 1, 1
	if running then
		text = "Checking prices: " .. done .. " of " .. total .. "..."
	elseif note then
		text, r, g, b = note[1], note[2] or 1, note[3] or 1, note[4] or 1
	elseif A.cancelNote then
		text, r, g, b = A.cancelNote, 1, 0.82, 0
	elseif n > 0 then
		text, r, g, b = n .. (n == 1 and " auction is undercut." or " auctions are undercut."), 1, 0.82, 0
	end
	page.status:SetText(text)
	page.status:SetTextColor(r, g, b)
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
		note = { "Cancelling " .. (row.name or "it") .. "..." }
	else
		note = { why or "That auction could not be cancelled.", 1, 0.5, 0.4 }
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

local function build(frame)
	page = frame

	-- Top: what the last click said, and asking for the list again.
	frame.refresh = K.Button(frame, "Refresh", 80, function()
		note = nil
		A.cancelNote = nil
		ask()
	end)
	frame.refresh:SetPoint("TOPLEFT", 74, -31)
	frame.status = K.Text(frame, "GameFontHighlightSmall")
	frame.status:SetPoint("LEFT", frame.refresh, "RIGHT", 10, 0)
	frame.status:SetWidth(430)

	local panel = K.Panel(frame, "auctionhouse-background-auctions")
	panel:SetPoint("TOPLEFT", 4, -62)
	panel:SetPoint("BOTTOMRIGHT", frame, "BOTTOMRIGHT", -4, 31)
	local cols = K.Columns(766, { { "Your auctions" }, { _G.AUCTION_HOUSE_QUANTITY_LABEL or "Quantity", 70, "RIGHT" }, { _G.AUCTION_HOUSE_HEADER_UNIT_PRICE or "Unit Price", 150, "RIGHT" }, { "Time Left", 90, "RIGHT" }, { "Against the market", 190 } })
	K.Headers(panel, cols)
	frame.list = UI.List(panel, 20, function(list)
		local row = K.Row(list)
		row.icon = K.SmallIcon(row, cols[1].x + 6)
		row.name = K.Text(row, "Number14FontWhite")
		row.name:SetPoint("LEFT", cols[1].x + 26, 0)
		row.name:SetWidth(cols[1].w - 32)
		row.qty = K.Cell(row, cols[2])
		row.price = K.Coins(row, 128)
		row.price:SetPoint("RIGHT", row, "LEFT", cols[3].x + cols[3].w - 8, 0)
		row.left = K.Cell(row, cols[4])
		row.state = K.Cell(row, cols[5], "GameFontHighlightSmall")
		row.OnHover = function(self)
			itemTip(self, self.auction)
		end
		row:SetScript("OnClick", function(self)
			if self.auction then
				K.Sound("IG_MAINMENU_OPTION_CHECKBOX_ON")
				pickedID = self.auction.id
				note = nil
				draw()
			end
		end)
		return row
	end, function(row, r, index)
		row.auction = r
		row:SetStripe(index)
		row.icon:Fill(r.icon, r.quality)
		row.name:SetText(ns.QualityText(r.quality or 1, r.name or ("Item " .. tostring(r.itemID))))
		row.qty:SetText(tostring(r.quantity or 1))
		row.price:SetAmount(r.unit, "bid only")
		row.left:SetText(r.sold and "" or span(r.left))
		row.state:SetText(standing(r))
		row:SetSelected(r.id == pickedID)
	end)
	frame.list:SetPoint("TOPLEFT", 4, -24)
	frame.list:SetPoint("BOTTOMRIGHT", -4, 4)
	frame.empty = K.Text(panel, "GameFontDisable", "CENTER")
	frame.empty:SetPoint("CENTER", 0, -10)

	-- Bottom right, where the game's own pages keep theirs: the buttons.
	frame.one = K.Button(frame, _G.AUCTION_HOUSE_CANCEL_AUCTION_BUTTON or "Cancel Auction", 116, function()
		local row = pickedRow()
		if row then
			cancel(row)
		end
	end)
	K.Tip(frame.one, "Cancel auction", "Takes down the auction picked in the list.")
	frame.one:SetPoint("BOTTOMRIGHT", -8, 6)
	frame.cut = K.Button(frame, "Cancel undercut", 144, function()
		local _, first = A.Undercut()
		if first then
			cancel(first)
		end
	end)
	K.Tip(frame.cut, "Cancel undercut", "Takes down the first of your auctions that somebody has undercut. One click, one auction: the game asks a click for each.")
	frame.cut:SetPoint("RIGHT", frame.one, "LEFT", -6, 0)
	frame.check = K.Button(frame, "Check prices", 100, function()
		note = nil
		local ok, why = A.CheckPrices()
		if not ok then
			note = { why, 1, 0.82, 0 }
		end
		draw()
	end)
	K.Tip(frame.check, "Check prices", "Asks the auction house what each thing you have on sale goes for now, one question for each thing.")
	frame.check:SetPoint("RIGHT", frame.cut, "LEFT", -6, 0)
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

ns.On("AUCTION_HOUSE_CLOSED", function()
	pickedID = nil
end)
