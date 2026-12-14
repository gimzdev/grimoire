-- The Shopping page of Grimoire's auction panel (UI/AuctionSell.lua): search the auction house by name, see what each
-- thing costs now, pick one and buy it. At the top, the search; on the left, the searches you made before; on the
-- right, what was found, cheapest first, and under it the auctions of the thing you picked with Buy beside them.
--
-- A commodity (cloth, ore, potions: things that stack) is bought by quantity, cheapest first, at the price the game
-- quotes: the first click asks for that price, the second pays it. Anything else is bought one auction at a time: pick
-- the auction, click Buy, then click again on the price to confirm. AuctionBuy.lua does the asking and the buying.
local _, ns = ...
local UI = ns.UI
local K = ns.Kit
local A = ns.Auction

local page
local picked -- the entry of A.found picked
local chosen -- the auction picked, for a thing that is not a commodity (a row of A.rows)
local armed -- what the next click on Buy pays for: "quote" or the auction
local exact = false
local looking = false
local relook -- a look at the auctions again is on its way

local BUY = _G.AUCTION_HOUSE_BUY_BUTTON or "Buy"

local function number(e)
	return tonumber(e:GetText() or "") or 0
end

local function shown()
	return page ~= nil and ns.AuctionPageShown("shop")
end

local function status(text, r, g, b)
	page.status:SetText(text or "")
	page.status:SetTextColor(r or 1, g or 1, b or 1)
end
local GOLD, RED, GREEN = { 1, 0.82, 0 }, { 1, 0.5, 0.4 }, { 0.4, 0.9, 0.4 }

local function disarm()
	armed = nil
	A.DropQuote()
	if page then
		page.buy:SetText(BUY)
	end
end

-- The auctions of the thing picked, and Buy ----------------------------------------------------------------------------

local function rowsOfPicked()
	if picked and (A.Looked()) == picked.id then
		return A.rows or {}
	end
	return {}
end

local function drawBuy()
	local rows = rowsOfPicked()
	local commodity = picked and picked.commodity
	if picked then
		page.slot:Fill(picked.icon, picked.quality)
		page.slot:Show()
		page.name:SetText(picked.name or ("Item " .. picked.id))
		page.name:SetTextColor(K.QualityColor(picked.quality or 1))
	else
		page.slot:Hide()
		page.name:SetText("")
	end
	page.heads[3].Text:SetText(picked ~= nil and not commodity and "Item Level" or "")
	page.auctions:SetData(rows, true)
	local note = ""
	if not picked then
		note = "Pick something above."
	elseif #rows == 0 then
		note = looking and "Looking it up..." or A.lookNote or "None on sale right now."
	end
	page.auctionsNote:SetText(note)
	page.auctionsNote:SetShown(note ~= "")
	-- Quantity, what it costs and Buy.
	local have = GetMoney and GetMoney() or 0
	page.qtyLabel:SetShown(commodity and true or false)
	page.qty:SetShown(commodity and true or false)
	local can = false
	local short = ns.Hex(ns.HEX.red, "  more than you have")
	if commodity then
		local q = math.max(0, math.floor(number(page.qty)))
		local total, there = A.Cost(rows, q)
		local quote = A.Quote()
		if quote and quote.total and armed == "quote" then
			can = quote.total <= have
			page.cost:SetText("The game's price for " .. quote.quantity .. ":\n" .. ns.Money(quote.total) .. (can and "" or short))
		elseif q > 0 and q <= there then
			can = total <= have
			page.cost:SetText(q .. " for about\n" .. ns.Money(total) .. (can and "" or short))
		elseif q > there and there > 0 then
			page.cost:SetText(ns.Hex(ns.HEX.gold, "Only " .. there .. " on sale."))
		else
			page.cost:SetText("")
		end
	elseif picked then
		if chosen and chosen.buyout and chosen.buyout > 0 and not chosen.mine then
			can = chosen.buyout <= have
			page.cost:SetText("Buyout\n" .. ns.Money(chosen.buyout) .. (can and "" or short))
		elseif chosen and chosen.mine then
			page.cost:SetText(ns.Hex(ns.HEX.fog, "That auction is yours."))
		elseif #rows > 0 then
			page.cost:SetText(ns.Hex(ns.HEX.fog, "Pick an auction with a buyout."))
		else
			page.cost:SetText("")
		end
	else
		page.cost:SetText("")
	end
	page.buy:SetEnabled(can)
end

local function lookUp()
	if not picked then
		return
	end
	looking = true
	chosen = nil
	if not A.LookupKey(picked) then
		looking = false
	end
	drawBuy()
end

local function pick(entry)
	disarm()
	status("")
	if entry and not entry.loaded then
		-- The auction house has not said yet whether it stacks, which decides how it is bought.
		status("The game is still loading this item: click it again in a moment.", GOLD[1], GOLD[2], GOLD[3])
		return
	end
	picked = entry
	chosen = nil
	page.qty:SetText(entry and entry.commodity and "1" or "")
	if entry then
		lookUp()
	else
		looking = false
		drawBuy()
	end
	page.found:Refresh()
end

local function buy()
	if not picked then
		return
	end
	if picked.commodity then
		local quote = A.Quote()
		if armed == "quote" and quote and quote.total then
			local ok, why = A.BuyQuote()
			armed = nil
			page.buy:SetText(BUY)
			if ok then
				status("Buying...")
			else
				status(why or "The purchase did not go through.", RED[1], RED[2], RED[3])
			end
		else
			local ok, why = A.AskQuote(picked.id, math.floor(number(page.qty)))
			if ok then
				status("Asking the game for its price...")
			else
				status(why, RED[1], RED[2], RED[3])
			end
		end
	elseif chosen then
		if armed == chosen then
			local ok, why = A.BuyRow(chosen)
			armed = nil
			page.buy:SetText(BUY)
			if ok then
				status("Buying...")
			else
				status(why or "The purchase did not go through.", RED[1], RED[2], RED[3])
			end
		else
			armed = chosen
			page.buy:SetText("Confirm")
			status("Click again to pay " .. ns.Money(chosen.buyout) .. ".", GOLD[1], GOLD[2], GOLD[3])
		end
	end
	-- Whatever the game answers, one more look a moment later shows what is left.
	if not relook then
		relook = true
		C_Timer.After(2, function()
			relook = nil
			if shown() and picked and not armed and not A.Quote() then
				lookUp()
			end
		end)
	end
	drawBuy()
end

-- What the search found -----------------------------------------------------------------------------------------------

local function drawFound()
	page.found:SetData(A.found or {}, true)
	local s = A.search
	local n = #(A.found or {})
	local note = ""
	if n > 0 then
		note = ""
	elseif not s then
		note = "Type a name above and press Enter."
	elseif not s.done then
		note = "Searching for " .. s.text .. "..."
	elseif A.shopNote then
		note = A.shopNote
	else
		note = "Nothing on sale by that name."
	end
	page.foundNote:SetText(note)
	page.foundNote:SetShown(note ~= "")
	page.more:SetShown(s ~= nil and s.more == true)
end

local function drawRecent()
	local list = A.Recent()
	page.recent:SetData(list, true)
	page.recentNote:SetShown(#list == 0)
end

local function go(text)
	disarm()
	picked, chosen, looking = nil, nil, false
	local ok, why = A.Browse(text, exact)
	if ok then
		status("")
	else
		status(why, GOLD[1], GOLD[2], GOLD[3])
	end
	drawRecent()
	drawFound()
	drawBuy()
end

-- Building the page ------------------------------------------------------------------------------------------------

local function itemTip(owner, entry)
	if not entry then
		return
	end
	GameTooltip:SetOwner(owner, "ANCHOR_RIGHT")
	local ok = false
	if GameTooltip.SetItemKey and entry.key then
		ok = pcall(GameTooltip.SetItemKey, GameTooltip, entry.key.itemID, entry.key.itemLevel or 0, entry.key.itemSuffix or 0)
	end
	if not ok and GameTooltip.SetItemByID then
		ok = pcall(GameTooltip.SetItemByID, GameTooltip, entry.id)
	end
	if ok then
		GameTooltip:Show()
	else
		GameTooltip:Hide()
	end
end

local function build(frame)
	page = frame

	-- Top: the search.
	frame.search = K.Search(frame, 240, "Search the auction house")
	frame.search:SetPoint("TOPLEFT", 76, -32)
	frame.search:HookScript("OnEnterPressed", function(self)
		self:ClearFocus()
		go(self:GetText())
	end)
	frame.find = K.Button(frame, _G.AUCTION_HOUSE_SEARCH_BUTTON or "Search", 80, function()
		frame.search:ClearFocus()
		go(frame.search:GetText())
	end)
	frame.find:SetPoint("LEFT", frame.search, "RIGHT", 8, 0)
	frame.exact = K.Check(frame, "Exact name", function(self)
		exact = self:GetChecked() and true or false
	end)
	K.Tip(frame.exact, "Exact name", "Only things whose name is exactly what you typed.")
	frame.exact:SetPoint("LEFT", frame.find, "RIGHT", 8, 0)

	-- Left: the searches before this one.
	local left = K.Panel(frame, "auctionhouse-background-categories")
	left:SetPoint("TOPLEFT", 4, -62)
	left:SetPoint("BOTTOMLEFT", 4, 31)
	left:SetWidth(168)
	K.Headers(left, K.Columns(160, { { "Recent searches" } }))
	frame.recent = UI.List(left, 20, function(list)
		local row = K.Row(list)
		row:RegisterForClicks("LeftButtonUp", "RightButtonUp")
		row.label = K.Text(row, "GameFontHighlightSmall")
		row.label:SetPoint("LEFT", 8, 0)
		row.label:SetPoint("RIGHT", -6, 0)
		row.OnHover = function(self)
			GameTooltip:SetOwner(self, "ANCHOR_RIGHT")
			GameTooltip:SetText(self.text or "", 1, 1, 1)
			GameTooltip:AddLine("Click to search again. Right-click to forget it.", 1, 0.82, 0, true)
			GameTooltip:Show()
		end
		row:SetScript("OnClick", function(self, button)
			if not self.text then
				return
			end
			if button == "RightButton" then
				A.Forget(self.text)
				drawRecent()
			else
				K.Sound("IG_MAINMENU_OPTION_CHECKBOX_ON")
				frame.search:SetText(self.text)
				go(self.text)
			end
		end)
		return row
	end, function(row, text, index)
		row.text = text
		row:SetStripe(index)
		row.label:SetText(text)
	end)
	frame.recent:SetPoint("TOPLEFT", 4, -24)
	frame.recent:SetPoint("BOTTOMRIGHT", -4, 4)
	frame.recentNote = K.Text(left, "GameFontDisableSmall", "CENTER")
	frame.recentNote:SetPoint("TOPLEFT", 12, -40)
	frame.recentNote:SetPoint("TOPRIGHT", -12, -40)
	frame.recentNote:SetWordWrap(true)
	frame.recentNote:SetText("Your searches stay here.")

	-- Right, above: what the search found.
	local found = K.Panel(frame, "auctionhouse-background-index")
	found:SetPoint("TOPLEFT", left, "TOPRIGHT", 1, 0)
	found:SetPoint("RIGHT", frame, "RIGHT", -4, 0)
	found:SetHeight(226)
	local cols = K.Columns(597, { { _G.AUCTION_HOUSE_HEADER_NAME or "Name" }, { "Price", 150, "RIGHT" }, { "Available", 90, "RIGHT" } })
	K.Headers(found, cols)
	frame.found = UI.List(found, 20, function(list)
		local row = K.Row(list)
		row.icon = K.SmallIcon(row, cols[1].x + 6)
		row.name = K.Text(row, "Number14FontWhite")
		row.name:SetPoint("LEFT", cols[1].x + 26, 0)
		row.name:SetWidth(cols[1].w - 32)
		row.price = K.Coins(row, 128)
		row.price:SetPoint("RIGHT", row, "LEFT", cols[2].x + cols[2].w - 8, 0)
		row.qty = K.Cell(row, cols[3])
		row.OnHover = function(self)
			itemTip(self, self.entry)
		end
		row:SetScript("OnClick", function(self)
			K.Sound("IG_MAINMENU_OPTION_CHECKBOX_ON")
			pick(self.entry)
		end)
		return row
	end, function(row, entry, index)
		row.entry = entry
		row:SetStripe(index)
		row.icon:Fill(entry.icon, entry.quality)
		local level = entry.level and entry.level > 0 and not entry.commodity and ("  " .. entry.level) or ""
		row.name:SetText(ns.QualityText(entry.quality or 1, entry.name or ("Item " .. entry.id)) .. ns.Hex(ns.HEX.fog, level))
		row.price:SetAmount(entry.min, "bid only")
		row.qty:SetText(tostring(entry.quantity or 0))
		row:SetSelected(picked ~= nil and A.KeyOf(picked.key) == A.KeyOf(entry.key))
	end)
	frame.found:SetPoint("TOPLEFT", 4, -24)
	frame.found:SetPoint("BOTTOMRIGHT", -4, 4)
	frame.foundNote = K.Text(found, "GameFontDisable", "CENTER")
	frame.foundNote:SetPoint("LEFT", 40, -10)
	frame.foundNote:SetPoint("RIGHT", -40, -10)
	frame.foundNote:SetWordWrap(true)
	frame.more = K.Button(found, "More", 70, function()
		A.More()
	end)
	K.Tip(frame.more, "More", "The auction house has more of this list.")
	frame.more:SetPoint("BOTTOMRIGHT", -26, 6)
	frame.more:Hide()

	-- Right, below: the auctions of the thing picked, and Buy beside them.
	local offer = K.Panel(frame, "auctionhouse-background-buy-noncommodities-market")
	offer:SetPoint("TOPLEFT", found, "BOTTOMLEFT", 0, -1)
	offer:SetPoint("BOTTOMRIGHT", frame, "BOTTOMRIGHT", -4, 31)
	local acols = K.Columns(379, { { _G.AUCTION_HOUSE_HEADER_UNIT_PRICE or "Unit Price", 150, "RIGHT" }, { "Available", 80, "RIGHT" }, { "Item Level", 80, "RIGHT" }, { "" } })
	frame.heads = K.Headers(offer, acols)
	frame.auctions = UI.List(offer, 20, function(list)
		local row = K.Row(list)
		row.price = K.Coins(row, 128)
		row.price:SetPoint("RIGHT", row, "LEFT", acols[1].x + acols[1].w - 8, 0)
		row.qty = K.Cell(row, acols[2])
		row.level = K.Cell(row, acols[3])
		row.mine = K.Cell(row, acols[4], "GameFontGreenSmall")
		row:SetScript("OnClick", function(self)
			-- A commodity is bought by quantity, cheapest first: there is no auction to pick.
			if not (picked and not picked.commodity and self.auction) then
				return
			end
			K.Sound("IG_MAINMENU_OPTION_CHECKBOX_ON")
			disarm()
			status("")
			chosen = self.auction
			drawBuy()
		end)
		return row
	end, function(row, r, index)
		row.auction = r
		row:SetStripe(index)
		row.price:SetAmount(r.unit, "bid only")
		row.qty:SetText(tostring(r.quantity or 1))
		row.level:SetText(picked and not picked.commodity and r.level and r.level > 0 and tostring(r.level) or "")
		row.mine:SetText(r.mine and "yours" or "")
		row:SetSelected(picked ~= nil and not picked.commodity and chosen == r)
	end)
	frame.auctions:SetPoint("TOPLEFT", 4, -24)
	frame.auctions:SetPoint("BOTTOMRIGHT", -222, 4)
	frame.auctionsNote = K.Text(offer, "GameFontDisable", "CENTER")
	frame.auctionsNote:SetPoint("CENTER", frame.auctions, "CENTER", 0, 0)

	local box = CreateFrame("Frame", nil, offer)
	box:SetPoint("TOPRIGHT", -6, -6)
	box:SetPoint("BOTTOMRIGHT", -6, 6)
	box:SetWidth(210)
	local rule = box:CreateTexture(nil, "ARTWORK")
	rule:SetColorTexture(1, 1, 1, 0.08)
	rule:SetPoint("TOPLEFT", -3, 0)
	rule:SetPoint("BOTTOMLEFT", -3, 0)
	rule:SetWidth(1)
	frame.slot = K.ItemSlot(box)
	frame.slot:SetPoint("TOPLEFT", 6, -6)
	frame.slot:SetScript("OnEnter", function(self)
		itemTip(self, picked)
	end)
	frame.slot:SetScript("OnLeave", function()
		GameTooltip:Hide()
	end)
	frame.name = K.Text(box, "GameFontNormal")
	frame.name:SetPoint("TOPLEFT", frame.slot, "TOPRIGHT", 8, -2)
	frame.name:SetPoint("RIGHT", -4, 0)
	frame.name:SetWordWrap(true)
	frame.name:SetMaxLines(2)
	frame.qtyLabel = K.Text(box, "GameFontNormalSmall")
	frame.qtyLabel:SetPoint("TOPLEFT", 8, -56)
	frame.qtyLabel:SetText(_G.AUCTION_HOUSE_QUANTITY_LABEL or "Quantity")
	frame.qty = K.Input(box, 60, true, 5)
	frame.qty:SetPoint("LEFT", frame.qtyLabel, "RIGHT", 12, 0)
	frame.qty:HookScript("OnTextChanged", function(_, user)
		if user then
			disarm()
			status("")
		end
		drawBuy()
	end)
	frame.qty:HookScript("OnEnterPressed", function(self)
		self:ClearFocus()
	end)
	frame.cost = K.Text(box, "GameFontHighlightSmall")
	frame.cost:SetPoint("TOPLEFT", 8, -82)
	frame.cost:SetPoint("RIGHT", -4, 0)
	frame.cost:SetWordWrap(true)
	frame.cost:SetSpacing(3)
	frame.buy = K.Button(box, BUY, 196, buy)
	frame.buy:SetPoint("BOTTOM", 0, 44)
	frame.status = K.Text(box, "GameFontHighlightSmall", "CENTER")
	frame.status:SetPoint("TOPLEFT", frame.buy, "BOTTOMLEFT", 0, -6)
	frame.status:SetPoint("TOPRIGHT", frame.buy, "BOTTOMRIGHT", 0, -6)
	frame.status:SetWordWrap(true)
	frame.status:SetMaxLines(3)

	drawBuy()
end

ns.AddAuctionPage({
	key = "shop",
	label = "Shopping",
	order = 10,
	tip = "Search the auction house by name and buy at the going price.",
	build = build,
	show = function()
		drawRecent()
		drawFound()
		-- The auctions of the thing picked, should another page have looked something else up meanwhile.
		if picked and (A.Looked()) ~= picked.id then
			lookUp()
		else
			drawBuy()
		end
	end,
	hide = function()
		disarm()
	end,
})

-- A shift-click on an item anywhere, while the search box has the cursor, writes its name there, as in the game's own
-- search.
local function hookLinks()
	local function insert(link)
		if not (page and page.search:IsVisible() and page.search:HasFocus() and type(link) == "string") then
			return
		end
		local name = link:match("%[(.-)%]")
		if name and name ~= "" then
			page.search:SetText(name)
		end
	end
	if type(ChatFrameUtil) == "table" and type(ChatFrameUtil.InsertLink) == "function" then
		hooksecurefunc(ChatFrameUtil, "InsertLink", insert)
	elseif type(ChatEdit_InsertLink) == "function" then
		hooksecurefunc("ChatEdit_InsertLink", insert)
	end
end
pcall(hookLinks)

ns.Listen("AUCTION_FOUND", function()
	if shown() then
		drawFound()
	end
end)

ns.Listen("AUCTION_ROWS", function()
	if not shown() or not picked or (A.Looked()) ~= picked.id then
		return
	end
	looking = false
	if not picked.commodity then
		-- The cheapest buyout that is not yours, to start with.
		chosen = nil
		for _, r in ipairs(A.rows or {}) do
			if r.buyout and r.buyout > 0 and not r.mine and r.id then
				chosen = r
				break
			end
		end
	end
	drawBuy()
end)

ns.Listen("AUCTION_QUOTE", function()
	if not shown() then
		return
	end
	local quote = A.Quote()
	if quote and quote.total then
		armed = "quote"
		page.buy:SetText("Confirm")
		status("Click again to pay the game's price.", GOLD[1], GOLD[2], GOLD[3])
	else
		armed = nil
		page.buy:SetText(BUY)
		status(A.shopNote or "The auction house gave no price.", GOLD[1], GOLD[2], GOLD[3])
	end
	drawBuy()
end)

ns.Listen("AUCTION_BOUGHT", function(okay)
	if not shown() then
		return
	end
	if okay then
		status("Bought: it is in your mailbox.", GREEN[1], GREEN[2], GREEN[3])
	else
		status("Not bought: somebody was faster, or the price moved.", RED[1], RED[2], RED[3])
	end
	C_Timer.After(1, function()
		if shown() and picked and not armed then
			lookUp()
		end
	end)
end)

ns.On("PLAYER_MONEY", function()
	if shown() then
		drawBuy()
	end
end)

ns.On("AUCTION_HOUSE_CLOSED", function()
	picked, chosen, armed, looking, relook = nil, nil, nil, false, nil
end)
