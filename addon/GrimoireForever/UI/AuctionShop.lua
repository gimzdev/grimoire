-- The Shopping page of Grimoire's auction panel (UI/AuctionSell.lua): search the auction house by name, see what each
-- thing costs now, pick one and buy it. On the left, the search and the searches you made before; on the right, what was
-- found, cheapest first, and under it the auctions of the thing you picked.
--
-- A commodity (cloth, ore, potions: things that stack) is bought by quantity, cheapest first, at the price the game
-- quotes: the first click asks for that price, the second pays it. Anything else is bought one auction at a time: pick
-- the auction, click Buy, then click again on the price to confirm. AuctionBuy.lua does the asking and the buying.
local _, ns = ...
local UI = ns.UI
local A = ns.Auction

local LEFT_W = 252
local RECENT_ROWS = 12
local ROWS = 5 -- auctions listed for the thing picked

local page, panel
local picked -- the entry of A.found picked
local chosen -- the auction picked, for a thing that is not a commodity (a row of A.rows)
local armed -- what the next click on Buy pays for: "quote" or the auction
local exact = false
local looking = false
local relook -- a look at the auctions again is on its way

local function number(e)
	return tonumber(e:GetText() or "") or 0
end

local function shown()
	return page ~= nil and ns.AuctionPageShown("shop")
end

local function status(text, color)
	page.status:SetText(text and color and ns.Hex(color, text) or text or "")
end

local function disarm()
	armed = nil
	A.DropQuote()
	if page then
		page.buy:SetLabel("Buy")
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
		page.icon:SetIcon(picked.icon, picked.quality)
		page.icon:Show()
		page.name:SetText(ns.QualityText(picked.quality or 1, picked.name or ("Item " .. picked.id)))
	else
		page.icon:Hide()
		page.name:SetText(ns.Hex(ns.HEX.fog, "Nothing picked"))
	end
	page.levelHead:SetShown(picked ~= nil and not commodity)
	for i, row in ipairs(page.rows) do
		local r = rows[i]
		if r and picked then
			row.auction = r
			row.price:SetText(r.unit and ns.Money(r.unit) or ns.Hex(ns.HEX.fog, "bid only"))
			row.qty:SetText(tostring(r.quantity or 1))
			row.level:SetText(not commodity and r.level and r.level > 0 and tostring(r.level) or "")
			row.mine:SetText(r.mine and "yours" or "")
			row:SetSelected(not commodity and chosen == r)
			row:Show()
		else
			row.auction = nil
			row:Hide()
		end
	end
	-- The line under the rows.
	if not picked then
		page.listNote:SetText("Pick something above.")
	elseif #rows == 0 then
		page.listNote:SetText(looking and "Looking it up..." or "None on sale right now.")
	elseif #rows > ROWS then
		page.listNote:SetText((#rows - ROWS) .. " more, dearer.")
	else
		page.listNote:SetText("")
	end
	-- Quantity, what it costs and Buy.
	local have = GetMoney and GetMoney() or 0
	page.qtyLabel:SetShown(commodity and true or false)
	page.qty:SetShown(commodity and true or false)
	local can = false
	if commodity then
		local q = math.max(0, math.floor(number(page.qty)))
		local total, there = A.Cost(rows, q)
		local quote = A.Quote()
		local short = ns.Hex(ns.HEX.red, "  more than you have")
		if quote and quote.total and armed == "quote" then
			can = quote.total <= have
			page.cost:SetText("The game's price for " .. quote.quantity .. ":  " .. ns.Money(quote.total) .. (can and "" or short))
		elseif q > 0 and q <= there then
			can = total <= have
			page.cost:SetText(q .. " for about  " .. ns.Money(total) .. (can and "" or short))
		elseif q > there and there > 0 then
			page.cost:SetText(ns.Hex(ns.HEX.gold, "Only " .. there .. " on sale."))
		else
			page.cost:SetText("")
		end
	elseif picked then
		if chosen and chosen.buyout and chosen.buyout > 0 and not chosen.mine then
			page.cost:SetText("Buyout  " .. ns.Money(chosen.buyout) .. (chosen.buyout > have and ns.Hex(ns.HEX.red, "  more than you have") or ""))
			can = chosen.buyout <= have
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
		status("The game is still loading this item: click it again in a moment.", ns.HEX.gold)
		return
	end
	picked = entry
	chosen = nil
	if page then
		page.qty:SetText(entry and entry.commodity and "1" or "")
	end
	if entry then
		lookUp()
	else
		looking = false
		drawBuy()
	end
	if page then
		page.list:Refresh()
	end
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
			page.buy:SetLabel("Buy")
			if ok then
				status("Buying...")
			else
				status(why or "The purchase did not go through.", ns.HEX.red)
			end
		else
			local ok, why = A.AskQuote(picked.id, math.floor(number(page.qty)))
			if ok then
				status("Asking the game for its price...")
			else
				status(why, ns.HEX.red)
			end
		end
	elseif chosen then
		if armed == chosen then
			local ok, why = A.BuyRow(chosen)
			armed = nil
			page.buy:SetLabel("Buy")
			if ok then
				status("Buying...")
			else
				status(why or "The purchase did not go through.", ns.HEX.red)
			end
		else
			armed = chosen
			page.buy:SetLabel("Confirm " .. ns.Money(chosen.buyout))
			status("Click again to pay.", ns.HEX.gold)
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
	page.list:SetData(A.found or {}, true)
	local s = A.search
	local n = #(A.found or {})
	if n > 0 then
		page.foundNote:SetText("")
	elseif not s then
		page.foundNote:SetText("Type a name on the left and press Enter.")
	elseif not s.done then
		page.foundNote:SetText("Searching for " .. s.text .. "...")
	elseif A.shopNote then
		page.foundNote:SetText(ns.Hex(ns.HEX.gold, A.shopNote))
	else
		page.foundNote:SetText("Nothing on sale by that name.")
	end
	page.foundNote:SetShown(n == 0)
	page.more:SetShown(s ~= nil and s.more == true)
end

local function drawRecent()
	local list = A.Recent()
	for i, row in ipairs(page.recent) do
		local text = list[i]
		if text then
			row.text = text
			row.label:SetText(text)
			row:Show()
		else
			row.text = nil
			row:Hide()
		end
	end
	page.recentNote:SetShown(#list == 0)
end

local function go(text)
	disarm()
	picked, chosen, looking = nil, nil, false
	local ok, why = A.Browse(text, exact)
	if ok then
		status("")
	else
		status(why, ns.HEX.gold)
	end
	drawRecent()
	drawFound()
	drawBuy()
end

-- Building the page ------------------------------------------------------------------------------------------------

local function label(parent, text, x, y)
	local t = UI.Text(parent, 11, ns.RGB.mist)
	t:SetPoint("TOPLEFT", x, y)
	t:SetText(text)
	return t
end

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

local function foundRow(list)
	local row = UI.Row(list)
	row.icon = UI.Icon(row, 18)
	row.icon:SetPoint("LEFT", 10, 0)
	row.icon:EnableMouse(false)
	row.name = UI.Text(row, 11.5, ns.RGB.white)
	row.name:SetPoint("LEFT", 36, 0)
	row.name:SetPoint("RIGHT", -190, 0)
	row.name:SetWordWrap(false)
	row.price = UI.Text(row, 11.5, ns.RGB.text, { justify = "RIGHT" })
	row.price:SetPoint("RIGHT", -70, 0)
	row.price:SetWidth(116)
	row.qty = UI.Text(row, 11.5, ns.RGB.mist, { justify = "RIGHT" })
	row.qty:SetPoint("RIGHT", -10, 0)
	row.qty:SetWidth(54)
	row:SetScript("OnClick", function(self)
		pick(self.entry)
	end)
	row:HookScript("OnEnter", function(self)
		itemTip(self, self.entry)
	end)
	row:HookScript("OnLeave", function()
		GameTooltip:Hide()
	end)
	return row
end

local function updateFound(row, entry)
	row.entry = entry
	row.icon:SetIcon(entry.icon, entry.quality)
	row.name:SetText(ns.QualityText(entry.quality or 1, entry.name or ("Item " .. entry.id)) .. (entry.level and entry.level > 0 and not entry.commodity and ns.Hex(ns.HEX.fog, "  " .. entry.level) or ""))
	row.price:SetText(entry.min and ns.Money(entry.min) or ns.Hex(ns.HEX.fog, "bid only"))
	row.qty:SetText(tostring(entry.quantity or 0))
	row:SetSelected(picked ~= nil and A.KeyOf(picked.key) == A.KeyOf(entry.key))
end

local function build(frame, p)
	page, panel = frame, p

	-- Left: the search and the searches before it.
	local left = UI.Card(frame, 10)
	left:SetPoint("TOPLEFT", p, "TOPLEFT", 8, -44)
	left:SetPoint("BOTTOMLEFT", p, "BOTTOMLEFT", 8, 32)
	left:SetWidth(LEFT_W)
	frame.search = UI.Search(left, LEFT_W - 24, "Search the auction house")
	frame.search:SetPoint("TOPLEFT", 12, -12)
	frame.search:SetScript("OnEnterPressed", function(self)
		self:ClearFocus()
		go(self:GetText())
	end)
	frame.exact = UI.Chip(left, "Exact name", function(self)
		exact = not exact
		self:SetSelected(exact)
	end)
	frame.exact.tip = "Only things whose name is exactly what you typed."
	frame.exact:SetPoint("TOPLEFT", 12, -48)
	local find = UI.Button(left, "Search", 76, 24, function()
		frame.search:ClearFocus()
		go(frame.search:GetText())
	end, "primary")
	find:SetPoint("TOPRIGHT", -12, -48)
	label(left, "Searched before", 14, -86)
	frame.recent = {}
	for i = 1, RECENT_ROWS do
		local row = UI.Row(left)
		row:SetHeight(22)
		row:SetPoint("TOPLEFT", 8, -84 - i * 23)
		row:SetPoint("TOPRIGHT", -8, -84 - i * 23)
		row.label = UI.Text(row, 11.5, ns.RGB.text)
		row.label:SetPoint("LEFT", 10, 0)
		row.label:SetPoint("RIGHT", -8, 0)
		row.label:SetWordWrap(false)
		row:SetScript("OnClick", function(self, button)
			if not self.text then
				return
			end
			if button == "RightButton" then
				A.Forget(self.text)
				drawRecent()
			else
				frame.search:SetText(self.text)
				go(self.text)
			end
		end)
		row:Hide()
		frame.recent[i] = row
	end
	frame.recentNote = UI.Text(left, 11, ns.RGB.fog, { wrap = true })
	frame.recentNote:SetPoint("TOPLEFT", 14, -108)
	frame.recentNote:SetPoint("TOPRIGHT", -14, -108)
	frame.recentNote:SetText("Your searches stay here: click one to search again, right-click to forget it.")

	-- Right, above: what the search found.
	local found = UI.Card(frame, 10)
	found:SetPoint("TOPLEFT", left, "TOPRIGHT", 10, 0)
	found:SetPoint("TOPRIGHT", p, "TOPRIGHT", -8, -44)
	found:SetHeight(196)
	label(found, "Name", 44, -12)
	local from = UI.Text(found, 11, ns.RGB.mist, { justify = "RIGHT" })
	from:SetPoint("TOPRIGHT", -94, -12)
	from:SetText("From")
	local sale = UI.Text(found, 11, ns.RGB.mist, { justify = "RIGHT" })
	sale:SetPoint("TOPRIGHT", -34, -12)
	sale:SetText("On sale")
	frame.list = UI.List(found, 24, foundRow, updateFound)
	frame.list:SetPoint("TOPLEFT", 8, -30)
	frame.list:SetPoint("BOTTOMRIGHT", -8, 8)
	frame.foundNote = UI.Text(found, 11.5, ns.RGB.fog, { wrap = true, justify = "CENTER" })
	frame.foundNote:SetPoint("LEFT", 30, -8)
	frame.foundNote:SetPoint("RIGHT", -30, -8)
	frame.more = UI.Button(found, "More", 64, 22, function()
		A.More()
	end)
	frame.more.tip = "The auction house has more of this list."
	frame.more:SetPoint("BOTTOMRIGHT", -24, 10)
	frame.more:Hide()

	-- Right, below: the auctions of the thing picked, and Buy.
	local buyCard = UI.Card(frame, 10)
	buyCard:SetPoint("TOPLEFT", found, "BOTTOMLEFT", 0, -10)
	buyCard:SetPoint("BOTTOMRIGHT", p, "BOTTOMRIGHT", -8, 32)
	frame.icon = UI.Icon(buyCard, 26)
	frame.icon:SetPoint("TOPLEFT", 14, -12)
	frame.name = UI.Text(buyCard, 13, ns.RGB.white, { weight = "bold" })
	frame.name:SetPoint("TOPLEFT", 48, -17)
	frame.name:SetPoint("TOPRIGHT", -170, -17)
	frame.name:SetWordWrap(false)
	label(buyCard, "Price per unit", 16, -46)
	label(buyCard, "Available", 200, -46)
	frame.levelHead = label(buyCard, "Item level", 290, -46)
	frame.rows = {}
	for i = 1, ROWS do
		local row = UI.Row(buyCard)
		row:SetHeight(18)
		row:SetPoint("TOPLEFT", 8, -46 - i * 19)
		row:SetPoint("TOPRIGHT", -8, -46 - i * 19)
		row.price = UI.Text(row, 11.5, ns.RGB.white)
		row.price:SetPoint("LEFT", 8, 0)
		row.qty = UI.Text(row, 11.5, ns.RGB.text)
		row.qty:SetPoint("LEFT", 192, 0)
		row.level = UI.Text(row, 11.5, ns.RGB.text)
		row.level:SetPoint("LEFT", 282, 0)
		row.mine = UI.Text(row, 11.5, ns.RGB.green)
		row.mine:SetPoint("LEFT", 372, 0)
		row:SetScript("OnClick", function(self)
			-- A commodity is bought by quantity, cheapest first: there is no auction to pick.
			if not (picked and not picked.commodity and self.auction) then
				return
			end
			disarm()
			status("")
			chosen = self.auction
			drawBuy()
		end)
		row:Hide()
		frame.rows[i] = row
	end
	frame.listNote = UI.Text(buyCard, 11, ns.RGB.fog, { justify = "RIGHT" })
	frame.listNote:SetPoint("TOPRIGHT", -16, -46)
	frame.listNote:SetWidth(120)

	frame.buy = UI.Button(buyCard, "Buy", 196, 30, buy, "primary")
	frame.buy:SetPoint("BOTTOMRIGHT", -16, 14)
	-- How many, for a commodity: at the top right, beside the name.
	frame.qty = CreateFrame("EditBox", nil, buyCard)
	frame.qty:SetSize(64, 24)
	UI.Field(frame.qty, 6)
	frame.qty:SetTextInsets(8, 8, 0, 0)
	frame.qty:SetNumeric(true)
	frame.qty:SetMaxLetters(5)
	frame.qty:SetPoint("TOPRIGHT", -16, -12)
	frame.qtyLabel = UI.Text(buyCard, 11, ns.RGB.mist, { justify = "RIGHT" })
	frame.qtyLabel:SetPoint("RIGHT", frame.qty, "LEFT", -8, 0)
	frame.qtyLabel:SetText("Quantity")
	frame.qty:SetScript("OnTextChanged", function(_, user)
		if user then
			disarm()
			status("")
		end
		drawBuy()
	end)
	frame.qty:SetScript("OnEnterPressed", frame.qty.ClearFocus)
	frame.qty:SetScript("OnEscapePressed", frame.qty.ClearFocus)
	-- What it costs, and under it what the last click said (two lines at most).
	frame.cost = UI.Text(buyCard, 11.5, ns.RGB.text)
	frame.cost:SetPoint("BOTTOMLEFT", 16, 44)
	frame.cost:SetPoint("BOTTOMRIGHT", -222, 44)
	frame.cost:SetWordWrap(false)
	frame.status = UI.Text(buyCard, 11, ns.RGB.mist, { wrap = true })
	frame.status:SetPoint("BOTTOMLEFT", 16, 10)
	frame.status:SetPoint("BOTTOMRIGHT", -222, 10)
	frame.status:SetHeight(28)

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
		page.buy:SetLabel("Confirm " .. ns.Money(quote.total))
		status("Click again to pay the game's price.", ns.HEX.gold)
	else
		armed = nil
		page.buy:SetLabel("Buy")
		status(A.shopNote or "The auction house gave no price.", ns.HEX.gold)
	end
	drawBuy()
end)

ns.Listen("AUCTION_BOUGHT", function(okay)
	if not shown() then
		return
	end
	if okay then
		status("Bought: it is in your mailbox.", ns.HEX.green)
	else
		status("Not bought: somebody was faster, or the price moved.", ns.HEX.red)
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
