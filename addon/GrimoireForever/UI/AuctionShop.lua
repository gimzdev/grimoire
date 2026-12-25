-- The Shopping page of Grimoire's auction panel (UI/AuctionSell.lua): search the auction house, see what each thing
-- costs now, pick one and buy it. At the top, the search: a name, a level range and the filters (the exact name,
-- usable by you, the rarities). On the left, the game's own categories (a click searches the one picked, with or
-- without a name) and under them the searches you made before. On the right, what was found, cheapest first (a click
-- on Name or Price sorts by it), and under it the auctions of the thing you picked with Buy beside them.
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
local filter = { usable = false, quality = {} } -- quality[rarity] = false for one unticked
local category -- the one of the game's categories picked, or nil
local sort, reverse = "price", false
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
		note = "Type a name above and press Enter, or pick a category."
	elseif not s.done then
		note = "Searching for " .. (s.text ~= "" and s.text or (s.category and s.category.name) or "it") .. "..."
	elseif A.shopNote then
		note = A.shopNote
	elseif s.text == "" then
		note = "Nothing on sale there with these filters."
	elseif s.category or s.minLevel or s.maxLevel or s.usable or (s.quality and next(s.quality) ~= nil) then
		note = "Nothing on sale by that name with these filters."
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

--- How many of the filters are set: for the button's label.
local function filtersSet()
	local n = (exact and 1 or 0) + (filter.usable and 1 or 0)
	for q = 0, 5 do
		if filter.quality[q] == false then
			return n + 1
		end
	end
	return n
end

local function markFilter()
	if page and page.filter then
		local n = filtersSet()
		page.filter:SetText(n > 0 and ("Filter (" .. n .. ")") or "Filter")
	end
end

local function markSort()
	for which, h in pairs(page and page.sorts or {}) do
		if h.arrow then
			h.arrow:SetShown(sort == which)
			-- as the game's own list turns its arrow
			h.arrow:SetTexCoord(0, 1, reverse and 1 or 0, reverse and 0 or 1)
		end
	end
end

local function drawCategories()
	local lines = A.Categories(category)
	page.categories:SetData(lines, true)
	page.categoriesNote:SetShown(#lines == 0)
end

local function go(text)
	disarm()
	picked, chosen, looking = nil, nil, false
	local ok, why = A.Browse(text, {
		exact = exact,
		minLevel = number(page.minLevel),
		maxLevel = number(page.maxLevel),
		usable = filter.usable,
		quality = filter.quality,
		category = category,
		sort = sort,
		reverse = reverse,
	})
	if ok then
		status("")
	else
		status(why, GOLD[1], GOLD[2], GOLD[3])
	end
	drawRecent()
	drawFound()
	drawBuy()
end

-- The filters, in one of the game's own menus under the Filter button --------------------------------------------------

local function filterMenu(owner)
	if not (type(MenuUtil) == "table" and MenuUtil.CreateContextMenu) then
		return
	end
	local stay = type(MenuResponse) == "table" and MenuResponse.Refresh or nil
	pcall(MenuUtil.CreateContextMenu, owner, function(_, root)
		root:CreateCheckbox("Exact name", function()
			return exact
		end, function()
			exact = not exact
			markFilter()
			return stay
		end)
		root:CreateCheckbox(_G.AUCTION_HOUSE_FILTER_USABLE_ONLY or "Usable only", function()
			return filter.usable
		end, function()
			filter.usable = not filter.usable
			markFilter()
			return stay
		end)
		root:CreateTitle(_G.AUCTION_HOUSE_FILTER_CATEGORY_RARITY or "Rarity")
		for q = 0, 5 do
			root:CreateCheckbox(ns.QualityText(q, _G["ITEM_QUALITY" .. q .. "_DESC"] or ("Rarity " .. q)), function()
				return filter.quality[q] ~= false
			end, function()
				if filter.quality[q] == false then
					filter.quality[q] = nil
				else
					filter.quality[q] = false
				end
				markFilter()
				return stay
			end, q)
		end
		root:CreateDivider()
		root:CreateButton("Reset", function()
			exact, filter.usable, filter.quality = false, false, {}
			markFilter()
		end)
	end)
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

	-- Top: the search, a level range, the filters.
	frame.search = K.Search(frame, 176, "Search the auction house")
	frame.search:SetPoint("TOPLEFT", 76, -32)
	local function search()
		frame.search:ClearFocus()
		frame.minLevel:ClearFocus()
		frame.maxLevel:ClearFocus()
		go(frame.search:GetText())
	end
	frame.search:HookScript("OnEnterPressed", search)
	local levelLabel = K.Text(frame, "GameFontHighlightSmall")
	levelLabel:SetPoint("LEFT", frame.search, "RIGHT", 12, 0)
	levelLabel:SetText(type(_G.LEVEL) == "string" and _G.LEVEL or "Level")
	frame.minLevel = K.Input(frame, 28, true, 2)
	frame.minLevel:SetPoint("LEFT", levelLabel, "RIGHT", 10, 0)
	local dash = K.Text(frame, "GameFontHighlightSmall", "CENTER")
	dash:SetPoint("LEFT", frame.minLevel, "RIGHT", 2, 0)
	dash:SetWidth(12)
	dash:SetText("-")
	frame.maxLevel = K.Input(frame, 28, true, 2)
	frame.maxLevel:SetPoint("LEFT", dash, "RIGHT", 6, 0)
	for _, box in ipairs({ frame.minLevel, frame.maxLevel }) do
		box:HookScript("OnEnterPressed", search)
		K.Tip(box, "Level range", "Only things for these levels. Leave one empty for no limit on that side.")
	end
	frame.minLevel:HookScript("OnTabPressed", function()
		frame.maxLevel:SetFocus()
	end)
	-- The filters sit in one of the game's menus. A client without those menus has no Filter button: the one filter it
	-- can still take, the exact name, is then a tick box in the button's place.
	local menus = type(MenuUtil) == "table" and MenuUtil.CreateContextMenu and true or false
	frame.filter = K.Button(frame, "Filter", 84, filterMenu)
	frame.filter:SetPoint("LEFT", frame.maxLevel, "RIGHT", 10, 0)
	K.Tip(frame.filter, "Filter", "The exact name, only things you can use, the rarities you want. They apply to the next search.")
	frame.filter:SetShown(menus)
	frame.find = K.Button(frame, _G.AUCTION_HOUSE_SEARCH_BUTTON or "Search", 80, search)
	frame.find:SetPoint("LEFT", frame.maxLevel, "RIGHT", menus and 102 or 10, 0)
	if not menus then
		frame.exact = K.Check(frame, "Exact name", function(self)
			exact = self:GetChecked() and true or false
		end)
		K.Tip(frame.exact, "Exact name", "Only things whose name is exactly what you typed.")
		frame.exact:SetPoint("LEFT", frame.find, "RIGHT", 8, 0)
	end

	-- Left, above: the game's own categories.
	local cats = K.Panel(frame, "auctionhouse-background-categories")
	cats:SetPoint("TOPLEFT", 4, -62)
	cats:SetSize(168, 288)
	K.Headers(cats, K.Columns(160, { { "Categories" } }))
	frame.categories = UI.List(cats, 20, function(list)
		local row = K.Row(list)
		row.label = K.Text(row, "GameFontHighlightSmall")
		row.label:SetPoint("RIGHT", -6, 0)
		row.OnHover = function(self)
			if self.line then
				GameTooltip:SetOwner(self, "ANCHOR_RIGHT")
				GameTooltip:SetText(self.line.name, 1, 1, 1)
				GameTooltip:AddLine(self.line.picked and "Click to let go of it." or "Click to search this category, with the name typed above if there is one.", 1, 0.82, 0, true)
				GameTooltip:Show()
			end
		end
		row:SetScript("OnClick", function(self)
			local line = self.line
			if not line then
				return
			end
			K.Sound("IG_MAINMENU_OPTION_CHECKBOX_ON")
			if line.picked then
				-- a second click lets go of it: back to the one above, or to none
				category = type(line.node.parent) == "table" and line.node.parent or nil
			else
				category = line.node
			end
			drawCategories()
			local text = frame.search:GetText() or ""
			if category or text ~= "" then
				go(text)
			end
		end)
		return row
	end, function(row, line, index)
		row.line = line
		row:SetStripe(index)
		row.label:SetPoint("LEFT", 8 + line.depth * 10, 0)
		row.label:SetText(line.name)
		if line.depth == 0 then
			row.label:SetTextColor(1, 0.82, 0)
		else
			row.label:SetTextColor(1, 1, 1)
		end
		row:SetSelected(line.picked)
	end)
	frame.categories:SetPoint("TOPLEFT", 4, -24)
	frame.categories:SetPoint("BOTTOMRIGHT", -4, 4)
	frame.categoriesNote = K.Text(cats, "GameFontDisableSmall", "CENTER")
	frame.categoriesNote:SetPoint("TOPLEFT", 12, -40)
	frame.categoriesNote:SetPoint("TOPRIGHT", -12, -40)
	frame.categoriesNote:SetWordWrap(true)
	frame.categoriesNote:SetText("This client lists no categories.")

	-- Left, below: the searches before this one.
	local left = K.Panel(frame, "auctionhouse-background-categories")
	left:SetPoint("TOPLEFT", cats, "BOTTOMLEFT", 0, -1)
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
	found:SetPoint("TOPLEFT", cats, "TOPRIGHT", 1, 0)
	found:SetPoint("RIGHT", frame, "RIGHT", -4, 0)
	found:SetHeight(226)
	local cols = K.Columns(597, { { _G.AUCTION_HOUSE_HEADER_NAME or "Name" }, { "Price", 150, "RIGHT" }, { "Available", 90, "RIGHT" } })
	local heads = K.Headers(found, cols)
	-- Name and Price sort the list: the auction house is asked again, in that order.
	frame.sorts = { name = heads[1], price = heads[2] }
	for which, h in pairs(frame.sorts) do
		h:EnableMouse(true)
		h:SetScript("OnClick", function()
			K.Sound("IG_MAINMENU_OPTION_CHECKBOX_ON")
			if sort == which then
				reverse = not reverse
			else
				sort, reverse = which, false
			end
			markSort()
			if A.search then
				go(A.search.text)
			end
		end)
		K.Tip(h, which == "name" and "Sort by name" or "Sort by price", "Click to sort by this. Click again to turn the order round.")
		h.arrow = h:CreateTexture(nil, "OVERLAY")
		h.arrow:SetSize(9, 8)
		if which == "name" then
			h.arrow:SetPoint("RIGHT", -8, 0)
		else
			h.arrow:SetPoint("LEFT", 8, 0)
		end
		if not K.Atlas(h.arrow, "auctionhouse-ui-sortarrow") then
			h.arrow:SetColorTexture(1, 0.82, 0, 0.9)
			h.arrow:SetSize(6, 3)
		end
	end
	markSort()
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
		drawCategories()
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

-- A Shift-click on an item, in a bag or on a link in chat, while this page is up: its name goes into the search box and
-- the search runs. The game's own auction window does the first on its Buy page, which lies under this one and takes
-- the name without showing it; it asks for no cursor in the box, so neither does this page. A box that had the cursor
-- for a link (chat, a macro, a recipe search) keeps it, as always. The game opens its stack-split box when nothing
-- took the link, which is the case under its Sell page: that box is closed again, the click was a search.
local function hookLinks()
	local function elsewhere()
		if type(ChatFrameUtil) == "table" and type(ChatFrameUtil.GetActiveWindow) == "function" and ChatFrameUtil.GetActiveWindow() then
			return true
		end
		if type(ChatEdit_GetActiveWindow) == "function" and ChatEdit_GetActiveWindow() then
			return true
		end
		-- any other box with the cursor: a macro's text, a recipe search, another add-on's
		local focus = type(GetCurrentKeyBoardFocus) == "function" and GetCurrentKeyBoardFocus() or nil
		return focus ~= nil and focus ~= page.search and focus ~= page.minLevel and focus ~= page.maxLevel
	end
	local function insert(link)
		if not (page and shown() and page.search:IsVisible() and type(link) == "string") then
			return
		end
		if not (link:find("item:", 1, true) or link:find("battlepet:", 1, true)) or elsewhere() then
			return
		end
		local name = link:match("%[(.-)%]")
		if not name or name == "" then
			return
		end
		page.search:SetText(name)
		page.search:ClearFocus()
		go(name)
		local split = StackSplitFrame
		if type(split) == "table" and split.IsShown and not split:IsShown() and C_Timer and C_Timer.After then
			C_Timer.After(0, function()
				if split:IsShown() then
					split:Hide()
				end
			end)
		end
	end
	-- The game's bags call the first; other add-ons' bags often still call the second, its older name.
	if type(ChatFrameUtil) == "table" and type(ChatFrameUtil.InsertLink) == "function" then
		hooksecurefunc(ChatFrameUtil, "InsertLink", insert)
	end
	if type(ChatEdit_InsertLink) == "function" then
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
