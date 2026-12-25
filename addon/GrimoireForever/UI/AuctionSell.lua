-- Grimoire's pages at the auction house: Shopping, Selling and Cancelling, an idea from Auctionator, written here from
-- the game's own auction calls and drawn with the game's own templates (UI/Kit.lua), so they sit in the window like
-- its own pages. This file is their tabs, their panel and the Selling page; UI/AuctionShop.lua and
-- UI/AuctionCancel.lua add the two others. Auction.lua does the work, within the game's rules: every search and
-- every post comes from a click here.
--
-- The tabs are real ones, after the game's own, under the window. They belong to a frame of Grimoire's, and the panel
-- is drawn over the window's page: nothing of the game's window is written to, so the game's own pages keep working
-- untouched. While a page of Grimoire's is up the game's tabs are drawn unpicked (and can be clicked); any of them puts
-- the game's page back. With another auction add-on's tabs there (Auctionator), Grimoire shows one tab, at the right,
-- and its three pages inside.
--
-- Selling: on the left the game's own form (the item, how many, the price, how long, Post); on the right, above,
-- everything in your bags the auction house takes, and below what the thing picked sells for now. The price filled in is
-- the lowest one listed, exactly. A right-click on something in your bags picks it here.
local _, ns = ...
local UI = ns.UI
local K = ns.Kit
local A = ns.Auction

local ROCK = "Interface\\FrameGeneral\\UI-Background-Rock"
local SLOT, GAP, PER_ROW = 37, 3, 10

local panel
local holder -- the frame that owns the tabs
local tabs = {} -- the tabs under the auction house's window: one per page, or one for all three
local current -- the key of the page that is open
local leftAt, leftOn -- when the game's window last took its page back, and whether the panel was up then
local makeSwitch -- the pages' picker inside the panel, beside another add-on's tabs

-- The pages of the panel: { key, label, tip, order, build(frame, panel), show(frame), hide(frame) }.
local PAGES = {}

--- Adds a page to Grimoire's auction panel. A page that fails to build is left out; the others stay.
function ns.AddAuctionPage(def)
	PAGES[#PAGES + 1] = def
	table.sort(PAGES, function(a, b)
		return (a.order or 50) < (b.order or 50)
	end)
end

local function pageOf(key)
	for _, d in ipairs(PAGES) do
		if d.key == key and not d.broken then
			return d
		end
	end
	for _, d in ipairs(PAGES) do
		if not d.broken then
			return d
		end
	end
	return nil
end

-- The Selling page ------------------------------------------------------------------------------------------------

local sell -- the page's frame, with its widgets
local selected -- the entry picked (Auction.Sellable)
local edited = false -- the price was typed or picked from the list: auctions coming in no longer change it
local looking = false
local postedAt -- when the game last said an auction of this page was created

local function number(e)
	return tonumber(e:GetText() or "") or 0
end

local function quantity()
	return math.max(0, math.min(number(sell.qty), A.MaxQuantity(selected)))
end

-- The game's own choice of duration, which its sell window keeps too.
local function duration()
	local d = tonumber(GetCVar and GetCVar("auctionHouseDurationDropdown") or "")
	return (d and d >= 1 and d <= 3) and d or 2
end

local function say(text, r, g, b)
	sell.status:SetText(text or "")
	sell.status:SetTextColor(r or 1, g or 1, b or 1)
end

-- Asks for the auctions of the thing picked. When the question cannot go out, the list says why (A.lookNote) and the
-- page waits for nothing.
local function lookUp()
	looking = A.Lookup(selected) == true
end

local function resetPost()
	A.Drop()
	sell.post:SetText(_G.AUCTION_HOUSE_POST_BUTTON or "Create Auction")
	say("")
end

--- Deposit, total and whether Post can go.
local function summary()
	local q, unit = quantity(), sell.price:GetAmount()
	local deposit = selected and q > 0 and A.Deposit(selected, duration(), q)
	sell.deposit:SetAmount(deposit or nil, "-")
	sell.total:SetAmount(q > 0 and unit > 0 and unit * q or nil, "-")
	sell.post:SetEnabled(selected ~= nil and q > 0 and unit > 0)
	for i, radio in ipairs(sell.durations) do
		radio:SetChecked(i == duration())
	end
end

local function drawRows()
	local rows = selected and A.rows or {}
	sell.heads[3].Text:SetText(selected ~= nil and not selected.commodity and "Item Level" or "")
	sell.list:SetData(rows, true)
	local note = ""
	if not selected then
		note = "Right-click something in your bags, or pick it above."
	elseif #rows == 0 then
		note = looking and "Looking it up..." or A.lookNote or "None on sale: the price is yours to set."
	end
	sell.note:SetText(note)
	sell.note:SetShown(note ~= "")
end

local function ringSelected()
	for _, b in ipairs(sell.slots) do
		b:Ring(b.entry ~= nil and selected ~= nil and b.entry.link == selected.link)
	end
end

local function pick(entry)
	selected = entry
	edited = false
	resetPost()
	if entry then
		local name = C_Item and C_Item.GetItemInfo and C_Item.GetItemInfo(entry.link)
		sell.slot:Fill(entry.icon, entry.quality)
		sell.name:SetText(name or entry.link)
		sell.name:SetTextColor(K.QualityColor(entry.quality or 1))
		sell.have:SetText("In your bags: " .. entry.count)
		sell.qty:SetText(tostring(A.MaxQuantity(entry)))
		sell.price:SetAmount(A.Suggest(entry.id, {}) or 0)
		lookUp()
	else
		sell.slot:Fill(nil)
		sell.name:SetText("")
		sell.have:SetText("")
		sell.qty:SetText("")
		sell.price:SetAmount(0)
		looking = false
		A.rows = {}
	end
	ringSelected()
	summary()
	drawRows()
end

-- Your bags: one slot for each thing the auction house takes, kinds in the order of the game's own categories.
local function drawBags()
	local n, still = 0, nil
	for _, g in ipairs(A.Sellable()) do
		for _, e in ipairs(g.items) do
			n = n + 1
			local b = sell.slots[n]
			if not b then
				b = K.ItemSlot(sell.grid)
				b:SetScript("OnClick", function(self)
					if self.entry then
						K.Sound("IG_MAINMENU_OPTION_CHECKBOX_ON")
						pick(self.entry)
					end
				end)
				b:SetScript("OnEnter", function(self)
					if self.entry then
						GameTooltip:SetOwner(self, "ANCHOR_RIGHT")
						GameTooltip:SetBagItem(self.entry.bag, self.entry.slot)
						GameTooltip:Show()
					end
				end)
				b:SetScript("OnLeave", function()
					GameTooltip:Hide()
				end)
				sell.slots[n] = b
			end
			local col, row = (n - 1) % PER_ROW, math.floor((n - 1) / PER_ROW)
			b:ClearAllPoints()
			b:SetPoint("TOPLEFT", col * (SLOT + GAP), -row * (SLOT + GAP))
			b.entry = e
			b:Fill(e.icon, e.quality, e.count)
			b:Show()
			if selected and e.link == selected.link then
				still = e
			end
		end
	end
	for i = n + 1, #sell.slots do
		sell.slots[i]:Hide()
		sell.slots[i].entry = nil
	end
	sell.grid:SetHeight(math.max(1, math.ceil(n / PER_ROW) * (SLOT + GAP) - GAP))
	sell.empty:SetShown(n == 0)
	sell.scroll:Move(0)
	if selected and not still then
		-- All of it went: the form empties, and still says what became of it.
		local posted = postedAt and GetTime() - postedAt < 5
		pick(nil)
		if posted then
			say("Posted.", 0.4, 0.9, 0.4)
		end
	elseif still then
		selected = still -- its count and slot may have moved
		sell.have:SetText("In your bags: " .. still.count)
		ringSelected()
		summary()
	end
end

--- Picks what a bag slot holds (a right-click in the bags, or an item dropped on the form). False when the auction
--- house does not take it.
local function pickSlot(bag, slot)
	local entry = A.EntryAt(bag, slot)
	if not entry then
		return false
	end
	drawBags()
	for _, b in ipairs(sell.slots) do
		if b.entry and b.entry.link == entry.link then
			entry = b.entry
		end
	end
	pick(entry)
	return true
end

-- The item on the cursor, dropped on the form: picked, and put back where it was.
local function takeCursor()
	local loc = C_Cursor and C_Cursor.GetCursorItem and C_Cursor.GetCursorItem()
	if not (loc and loc.GetBagAndSlot) then
		return false
	end
	local bag, slot = loc:GetBagAndSlot()
	if ClearCursor then
		ClearCursor()
	end
	if not (bag and slot and pickSlot(bag, slot)) then
		say("The auction house does not take that.", 1, 0.5, 0.4)
	end
	return true
end

local function post()
	if A.Pending() then
		A.Confirm()
		sell.post:SetText(_G.AUCTION_HOUSE_POST_BUTTON or "Create Auction")
		say("Posting...")
		return
	end
	local result, why = A.Post(selected, quantity(), sell.price:GetAmount(), duration())
	if result == "confirm" then
		sell.post:SetText("Post anyway")
		say("The game asks first: that price is far from the market.", 1, 0.82, 0)
	elseif result == "posted" then
		say("Posting...")
	elseif why then
		say(why, 1, 0.5, 0.4)
	end
end

local function label(parent, text, y)
	local t = K.Text(parent, "GameFontNormal", "RIGHT")
	t:SetPoint("TOPLEFT", 11, y)
	t:SetSize(93, 33)
	t:SetText(text)
	return t
end

local function buildSell(page)
	sell = page
	page.hint = K.Text(page, "GameFontDisableSmall")
	page.hint:SetPoint("TOPLEFT", 72, -36)
	page.hint:SetText("Right-click something in your bags to sell it, or pick it at the right.")

	-- Left: the game's own selling form.
	local form = K.Panel(page, "auctionhouse-background-sell-left")
	form:SetPoint("TOPLEFT", 4, -62)
	form:SetSize(363, 445)
	page.form = form
	local head = CreateFrame("Frame", nil, form)
	head:SetSize(342, 72)
	head:SetPoint("TOPLEFT", 11, -12)
	local art = head:CreateTexture(nil, "BACKGROUND")
	art:SetPoint("CENTER")
	if not K.Atlas(art, "auctionhouse-itemheaderframe", true) then
		art:SetAllPoints()
		art:SetColorTexture(0, 0, 0, 0.35)
	end
	page.slot = K.BigSlot(head)
	page.slot:SetPoint("LEFT", 10, 0)
	page.slot:SetScript("OnClick", function()
		-- With an item in hand, it is picked; without, the form is emptied.
		if not takeCursor() and selected then
			pick(nil)
		end
	end)
	page.slot:SetScript("OnReceiveDrag", takeCursor)
	page.slot:SetScript("OnEnter", function(self)
		GameTooltip:SetOwner(self, "ANCHOR_RIGHT")
		if selected then
			GameTooltip:SetBagItem(selected.bag, selected.slot)
		else
			GameTooltip:SetText("Drop an item here", 1, 1, 1)
			GameTooltip:AddLine("Or right-click it in your bags.", 1, 0.82, 0, true)
		end
		GameTooltip:Show()
	end)
	page.slot:SetScript("OnLeave", function()
		GameTooltip:Hide()
	end)
	page.name = K.Text(head, "GameFontNormalLarge")
	page.name:SetPoint("TOPLEFT", page.slot, "TOPRIGHT", 11, -8)
	page.name:SetPoint("RIGHT", -14, 0)
	page.have = K.Text(head, "GameFontHighlightSmall")
	page.have:SetPoint("BOTTOMLEFT", page.slot, "BOTTOMRIGHT", 11, 8)

	label(form, _G.AUCTION_HOUSE_QUANTITY_LABEL or "Quantity", -100)
	page.qty = K.BigInput(form, 110, 5)
	page.qty:SetPoint("TOPLEFT", 122, -100)
	page.qty:HookScript("OnTextChanged", function(_, user)
		if user then
			resetPost()
		end
		summary()
	end)
	page.max = K.Button(form, _G.AUCTION_HOUSE_MAX_QUANTITY_BUTTON or "Max", 75, function()
		if selected then
			page.qty:SetText(tostring(A.MaxQuantity(selected)))
			resetPost()
			summary()
		end
	end)
	page.max:SetPoint("LEFT", page.qty, "RIGHT", 6, 2)

	label(form, _G.AUCTION_HOUSE_UNIT_PRICE_LABEL or "Unit Price", -148)
	page.price = K.Money(form)
	page.price:SetPoint("TOPLEFT", 122, -148)
	page.price:OnChange(function(user)
		if user then
			edited = true
			resetPost()
		end
		summary()
		if sell.list then
			sell.list:Refresh() -- the line whose price it now matches is the one marked
		end
	end)

	label(form, _G.AUCTION_HOUSE_DURATION_LABEL or "Duration", -196)
	page.durations = {}
	for i, text in ipairs(A.Durations()) do
		local hours = text:match("%d+")
		local radio = K.Radio(form, hours and (hours .. "h") or text, function()
			if SetCVar then
				SetCVar("auctionHouseDurationDropdown", i)
			end
			resetPost()
			summary()
		end)
		K.Tip(radio, text)
		radio:SetPoint("TOPLEFT", 124 + (i - 1) * 62, -204)
		page.durations[i] = radio
	end

	local dep = label(form, _G.AUCTION_HOUSE_DEPOSIT_LABEL or "Deposit", -236)
	dep:SetHeight(20)
	page.deposit = K.Coins(form, 128)
	page.deposit:SetPoint("TOPLEFT", 122, -238)
	local tot = label(form, _G.AUCTION_HOUSE_TOTAL_PRICE_LABEL or "Total Price", -262)
	tot:SetHeight(20)
	page.total = K.Coins(form, 128)
	page.total:SetPoint("TOPLEFT", 122, -264)

	page.post = K.Button(form, _G.AUCTION_HOUSE_POST_BUTTON or "Create Auction", 194, post)
	page.post:SetPoint("TOPLEFT", 85, -300)
	page.status = K.Text(form, "GameFontHighlightSmall", "CENTER")
	page.status:SetPoint("TOPLEFT", 16, -332)
	page.status:SetPoint("TOPRIGHT", -16, -332)
	page.status:SetWordWrap(true)

	-- Right, above: your bags.
	local bags = K.Panel(page, "auctionhouse-background-sell-right")
	bags:SetPoint("TOPLEFT", form, "TOPRIGHT", 1, 0)
	bags:SetPoint("RIGHT", page, "RIGHT", -4, 0)
	bags:SetHeight(189)
	page.bags = bags
	K.Headers(bags, K.Columns(402, { { "Your bags" } }))
	local scroll = CreateFrame("ScrollFrame", nil, bags)
	scroll:SetPoint("TOPLEFT", 7, -25)
	scroll:SetPoint("BOTTOMRIGHT", -19, 5)
	local grid = CreateFrame("Frame", nil, scroll)
	grid:SetSize(PER_ROW * (SLOT + GAP), 1)
	scroll:SetScrollChild(grid)
	local thumb = bags:CreateTexture(nil, "OVERLAY")
	thumb:SetColorTexture(1, 1, 1, 0.25)
	thumb:SetWidth(4)
	thumb:Hide()
	--- Scrolls the bags by rows; the thin bar at the right shows where.
	function scroll:Move(rows)
		local max = math.max(0, grid:GetHeight() - self:GetHeight())
		local to = math.min(max, math.max(0, self:GetVerticalScroll() + rows * (SLOT + GAP)))
		self:SetVerticalScroll(to)
		thumb:SetShown(max > 0)
		if max > 0 then
			local room = self:GetHeight()
			local size = math.max(16, room * room / grid:GetHeight())
			thumb:SetHeight(size)
			thumb:ClearAllPoints()
			thumb:SetPoint("TOPRIGHT", bags, "TOPRIGHT", -8, -25 - (room - size) * to / max)
		end
	end
	scroll:EnableMouseWheel(true)
	scroll:SetScript("OnMouseWheel", function(self, delta)
		self:Move(-delta)
	end)
	page.scroll, page.grid, page.slots = scroll, grid, {}
	page.empty = K.Text(bags, "GameFontDisable", "CENTER")
	page.empty:SetPoint("CENTER", 0, -10)
	page.empty:SetText("Nothing in your bags the auction house takes.")

	-- Right, below: what it sells for now. A click on a line takes its price.
	local market = K.Panel(page, "auctionhouse-background-sell-right")
	market:SetPoint("TOPLEFT", bags, "BOTTOMLEFT", 0, -1)
	market:SetPoint("BOTTOMRIGHT", page, "BOTTOMRIGHT", -4, 31)
	page.market = market
	local cols = K.Columns(402, { { _G.AUCTION_HOUSE_HEADER_UNIT_PRICE or "Unit Price", 150, "RIGHT" }, { "Available", 86, "RIGHT" }, { "Item Level", 86, "RIGHT" }, { "" } })
	page.heads = K.Headers(market, cols)
	page.list = UI.List(market, 20, function(list)
		local row = K.Row(list)
		row.price = K.Coins(row, 128)
		row.price:SetPoint("RIGHT", row, "LEFT", cols[1].x + cols[1].w - 8, 0)
		row.qty = K.Cell(row, cols[2])
		row.level = K.Cell(row, cols[3])
		row.mine = K.Cell(row, cols[4], "GameFontGreenSmall")
		row:SetScript("OnClick", function(self)
			local r = self.auction
			if r and r.unit then
				K.Sound("IG_MAINMENU_OPTION_CHECKBOX_ON")
				edited = true
				resetPost()
				sell.price:SetAmount(A.Fit(r.unit))
				summary()
				sell.list:Refresh()
			end
		end)
		return row
	end, function(row, r, index)
		row.auction = r
		row:SetStripe(index)
		row.price:SetAmount(r.unit, "bid only")
		row.qty:SetText(tostring(r.quantity or 1))
		row.level:SetText(selected and not selected.commodity and r.level and r.level > 0 and tostring(r.level) or "")
		row.mine:SetText(r.mine and "yours" or "")
		row:SetSelected(r.unit ~= nil and A.Fit(r.unit) == sell.price:GetAmount())
	end)
	page.list:SetPoint("TOPLEFT", 4, -24)
	page.list:SetPoint("BOTTOMRIGHT", -4, 4)
	page.note = K.Text(market, "GameFontDisable", "CENTER")
	page.note:SetPoint("CENTER", 0, -10)
	pick(nil)
end

local function showSell()
	drawBags()
	drawRows()
	summary()
	-- The auctions of the thing picked, should another page have looked something else up meanwhile.
	if selected and (A.Looked()) ~= selected.id then
		lookUp()
		drawRows()
	end
end

ns.AddAuctionPage({
	key = "sell",
	label = "Selling",
	order = 20,
	tip = "Sell what is in your bags, at the going price.",
	build = buildSell,
	show = showSell,
	hide = function()
		A.Drop()
	end,
})

-- The full scan, at the top of every page -------------------------------------------------------------------------

local function age(seconds)
	local mins = math.floor(seconds / 60)
	return mins < 1 and "just now" or mins < 60 and (mins .. " min ago") or mins < 1440 and (math.floor(mins / 60) .. " h ago") or (math.floor(mins / 1440) .. " days ago")
end

local function drawScan()
	local running, done, total, waited = A.Scanning()
	local b = A.Book()
	local wait = A.ScanWait()
	local text
	if running and total > 0 then
		text = string.format("Scanning: %d%%", math.floor(done / total * 100))
	elseif running then
		-- asked for, not answered yet: how long it has been, so that the wait is seen to go on
		waited = math.max(0, math.floor(waited or 0))
		text = string.format("Scanning... %d:%02d", math.floor(waited / 60), waited % 60)
	elseif A.unanswered and wait > 0 then
		-- the scan just asked for got no answer: said until the next one is allowed, with why on the button
		text = "No answer"
	elseif b and b.full then
		text = "Prices: " .. age(time() - b.full)
	else
		text = "No prices yet"
	end
	panel.scanInfo:SetText(text)
	panel.scan:SetEnabled(wait <= 0)
	local body = "Reads every auction now, for the prices in your tooltips."
	if running and total == 0 then
		body = body .. " The auction house is putting its list together: with many auctions that takes a minute or more."
	end
	if b and b.full then
		body = body .. " The last one read " .. (b.n or 0) .. " auctions, " .. age(time() - b.full) .. "."
	end
	if wait > 0 and not running then
		body = body .. " The next one in " .. math.ceil(wait / 60) .. " min: the game allows one every 15 minutes."
	end
	if A.note then
		body = body .. " " .. A.note
	end
	K.Tip(panel.scan, "Full scan", body)
end

-- The panel -----------------------------------------------------------------------------------------------------------

-- The game's own tabs, drawn unpicked while a page of Grimoire's is up (a picked tab takes no click), and put back
-- as the game had them. Only their looks are touched, by the game's own two helpers.
local function gameTabs(unpick)
	local host = AuctionHouseFrame
	if not (host and type(host.Tabs) == "table") then
		return
	end
	if unpick then
		if PanelTemplates_DeselectTab then
			for _, tab in ipairs(host.Tabs) do
				pcall(PanelTemplates_DeselectTab, tab)
			end
		end
	elseif PanelTemplates_UpdateTabs then
		pcall(PanelTemplates_UpdateTabs, host)
	end
end

local function markTabs()
	local up = panel ~= nil and panel:IsShown()
	for _, tab in ipairs(tabs) do
		tab:SetSelected(up and (tab.page == nil or tab.page == current))
	end
	if panel and panel.switch then
		for _, radio in ipairs(panel.switch) do
			radio:SetChecked(radio.page == current)
		end
	end
end

-- The panel's pieces and pages, set against the game's window as it stands now. The game raises that window, and
-- all it holds, over the other windows of its layer whenever something of it is clicked, and a page may be built
-- long after the panel: so no level is kept as a number, each is read off the window when the panel shows a page.
--   the strip under the title: in the window's own layer, under its portrait, over all else there;
--   the rest: in the layer of the game's favourite stars, just over them (they sit a dozen levels over the window);
--   the pages: over the rest.
local function relevel(p)
	p = p or panel
	local host = AuctionHouseFrame
	if not (p and host) then
		return
	end
	local level = host:GetFrameLevel() or 1
	local portrait = host.PortraitContainer and host.PortraitContainer.GetFrameLevel and host.PortraitContainer:GetFrameLevel() or (level + 395)
	p.head:SetFrameLevel(math.max(1, portrait - 20))
	p.body:SetFrameLevel(level + 30)
	p.foot:SetFrameLevel(level + 30)
	p.strip:SetFrameLevel(level + 30)
	for _, d in ipairs(PAGES) do
		if d.frame then
			d.frame:SetFrameLevel(level + 40)
		end
	end
end

-- Opens a page of the panel. A page that raises an error while it is built or shown is left out, and says so once.
local function open(key)
	local def = pageOf(key)
	if not (panel and def) then
		return
	end
	for _, d in ipairs(PAGES) do
		if d ~= def and d.frame and d.frame:IsShown() then
			d.frame:Hide()
			if d.hide then
				pcall(d.hide, d.frame)
			end
		end
	end
	local ok, err = true, nil
	if not def.frame then
		def.frame = CreateFrame("Frame", nil, panel)
		def.frame:SetAllPoints(panel)
		def.frame:SetFrameStrata("HIGH")
		relevel()
		def.frame:Hide()
		ok, err = pcall(def.build, def.frame, panel)
	end
	if ok then
		current = def.key
		def.frame:Show()
		if def.show then
			ok, err = pcall(def.show, def.frame)
		end
	end
	if not ok then
		def.broken = true
		def.frame:Hide()
		ns.Print("the " .. def.label .. " page could not open here (" .. tostring(err) .. "). The other pages still work.")
		if def.key ~= "sell" then
			return open("sell")
		end
		return
	end
	if ns.char then
		ns.char.ahPage = current
	end
	markTabs()
end

-- One piece of the panel's background: the window's own rock, taking the mouse so nothing under it is clicked. The
-- pieces under the title also carry the window's streaks, as the window has them there.
local function piece(parent, strata, level, streaks)
	local f = CreateFrame("Frame", nil, parent)
	f:SetFrameStrata(strata)
	f:SetFrameLevel(level)
	f:EnableMouse(true)
	local t = f:CreateTexture(nil, "BACKGROUND")
	t:SetAllPoints()
	t:SetTexture(ROCK)
	t:SetHorizTile(true)
	t:SetVertTile(true)
	if streaks then
		local band = f:CreateTexture(nil, "BORDER")
		if K.Atlas(band, "_UI-Frame-TopTileStreaks") then
			band:SetHorizTile(true)
			band:SetPoint("TOPLEFT", 0, 1)
			band:SetPoint("TOPRIGHT", 0, 1)
			band:SetHeight(41)
		else
			band:Hide()
		end
	end
	return f
end

local function build()
	local host = AuctionHouseFrame
	local p = CreateFrame("Frame", "GrimoireForeverAuction", host)
	p:SetAllPoints(host)
	-- The game's pages hold pieces far above their own level (its Create Auction button, 350 above the window) and
	-- its favourite stars sit in a higher layer still (HIGH, a dozen levels above the window at most). The panel goes
	-- over all of them and leaves the window's portrait, edge and money box alone: the strip under the title, where the
	-- portrait reaches, stays in the window's own layer, below the portrait and above everything else there; the rest is
	-- in the stars' layer, just above them.
	-- (relevel sets every level, each time a page is shown.)
	local head = piece(p, host:GetFrameStrata() or "MEDIUM", 1, true)
	head:SetPoint("TOPLEFT", 4, -22)
	head:SetPoint("BOTTOMRIGHT", host, "TOPRIGHT", -4, -62)
	local body = piece(p, "HIGH", 1)
	body:SetPoint("TOPLEFT", 4, -62)
	body:SetPoint("BOTTOMRIGHT", host, "BOTTOMRIGHT", -4, 29)
	local foot = piece(p, "HIGH", 1)
	foot:SetPoint("TOPLEFT", host, "BOTTOMLEFT", 169, 29)
	foot:SetPoint("BOTTOMRIGHT", host, "BOTTOMRIGHT", -4, 4)
	p.head, p.body, p.foot = head, body, foot
	panel = p

	-- Top right, on every page: the full scan. Its button lives in the strip's own layer, above the strip.
	local strip = CreateFrame("Frame", nil, p)
	strip:SetAllPoints(head)
	strip:SetFrameStrata("HIGH")
	p.strip = strip
	relevel(p)
	p.scan = K.Button(strip, "Full scan", 96, function()
		local ok, why = A.Scan()
		if not ok and why then
			A.note = why
		end
		drawScan()
	end)
	p.scan:SetPoint("TOPRIGHT", host, "TOPRIGHT", -10, -31)
	p.scanInfo = K.Text(strip, "GameFontHighlightSmall", "RIGHT")
	p.scanInfo:SetPoint("RIGHT", p.scan, "LEFT", -8, 0)

	p:SetScript("OnShow", drawScan)
	local since = 0
	p:SetScript("OnUpdate", function(_, elapsed)
		since = since + elapsed
		if since >= 1 then
			since = 0
			drawScan()
		end
	end)
	p:Hide()
	return p
end

-- While the panel is up, the game's own warning about a far-off price (its dialog posts only from its own window) is
-- left to the panel's "Post anyway"; the game's window gets it back when the panel goes.
local held = false
local function holdWarning(on)
	local f = AuctionHouseFrame
	if not (f and f.IsEventRegistered) then
		return
	end
	if on and not held and f:IsEventRegistered("AUCTION_HOUSE_POST_WARNING") then
		f:UnregisterEvent("AUCTION_HOUSE_POST_WARNING")
		held = true
	elseif not on and held then
		f:RegisterEvent("AUCTION_HOUSE_POST_WARNING")
		held = false
	end
end

local function hide()
	local was = panel ~= nil and panel:IsShown()
	leftAt, leftOn = GetTime(), was
	if was then
		panel:Hide()
		for _, d in ipairs(PAGES) do
			if d.frame and d.frame:IsShown() and d.hide then
				pcall(d.hide, d.frame)
			end
		end
		gameTabs(false)
	end
	holdWarning(false)
	markTabs()
end

local function show(key)
	panel = panel or build()
	relevel()
	panel:Show()
	holdWarning(true)
	gameTabs(true)
	open(key or current or (ns.char and ns.char.ahPage) or "sell")
	makeSwitch()
	markTabs()
end

-- A right-click on something in the bags makes the game open its own selling page with it. When a page of Grimoire's
-- was up at that moment, Grimoire's Selling page comes back instead, with the item picked; the game's page keeps
-- what it was given, unseen, and the item is not left looking locked in the bag.
local function onPostItem(_, itemLocation)
	if not (leftOn and leftAt == GetTime() and itemLocation and itemLocation.GetBagAndSlot) then
		return
	end
	leftOn = false
	local ok, bag, slot = pcall(itemLocation.GetBagAndSlot, itemLocation)
	if not (ok and bag and slot and A.EntryAt(bag, slot)) then
		return
	end
	show("sell")
	if sell and ns.AuctionPageShown("sell") then
		pickSlot(bag, slot)
		if C_Item and C_Item.UnlockItem then
			pcall(C_Item.UnlockItem, itemLocation)
		end
	end
end

-- Another add-on with tabs of its own under the auction house's window.
local function crowded()
	local loaded = (C_AddOns and C_AddOns.IsAddOnLoaded) or IsAddOnLoaded
	if type(loaded) ~= "function" then
		return false
	end
	for _, name in ipairs({ "Auctionator", "TradeSkillMaster", "Auc-Advanced" }) do
		local ok, on = pcall(loaded, name)
		if ok and on then
			return true
		end
	end
	return false
end

-- The last tab under the game's window that shows: one of the game's own, or another add-on's that joined the
-- game's list after them.
local function lastTab(host)
	local last
	if type(host.Tabs) == "table" then
		for _, tab in ipairs(host.Tabs) do
			if type(tab) == "table" and tab.IsShown and tab:IsShown() then
				last = tab
			end
		end
	end
	return last or host.AuctionsTab
end

-- Grimoire's tabs stand after that one, spaced as the game spaces its own: the game sets each of its tabs three to
-- the right of the one before, tops level (PanelTemplates_AnchorTabs, as the window loads; the closer spacing
-- written in the window's XML does not survive it). Done each time the window opens: another add-on may have hung
-- its tab there since.
local function placeTabs()
	local host = AuctionHouseFrame
	if not (host and holder) or holder.crowded then
		return
	end
	local prev = lastTab(host)
	for _, tab in ipairs(tabs) do
		tab:ClearAllPoints()
		if prev then
			tab:SetPoint("TOPLEFT", prev, "TOPRIGHT", 3, 0)
		else
			tab:SetPoint("BOTTOMLEFT", host, "BOTTOMLEFT", 20, -28)
		end
		prev = tab
	end
end

local function makeTabs()
	local host = AuctionHouseFrame
	if holder or not host then
		return
	end
	holder = CreateFrame("Frame", nil, host)
	holder:SetSize(1, 1)
	holder:SetPoint("BOTTOMLEFT")
	if crowded() then
		-- One tab, at the right end, clear of the other add-on's tabs: the three pages are picked inside.
		local tab = K.Tab(holder, "Grimoire", function()
			show()
		end)
		K.Tip(tab, "Grimoire", "Shopping, selling and cancelling.")
		tab:SetPoint("TOPRIGHT", host, "BOTTOMRIGHT", -12, 4)
		tabs[1] = tab
		holder.crowded = true
	else
		for _, d in ipairs(PAGES) do
			local tab = K.Tab(holder, d.label, function()
				show(d.key)
			end)
			tab.page = d.key
			tabs[#tabs + 1] = tab
		end
	end
	-- Any of the game's tabs, or the game opening its own selling page, puts the game's page back.
	if host.SetDisplayMode then
		hooksecurefunc(host, "SetDisplayMode", hide)
	end
	if host.SetPostItem then
		hooksecurefunc(host, "SetPostItem", onPostItem)
	end
end

-- Beside another add-on's tabs there is one tab for the three pages: they are picked at the bottom of the panel.
function makeSwitch()
	if not (holder and holder.crowded and panel) or panel.switch then
		return
	end
	panel.switch = {}
	local x = 6
	for _, d in ipairs(PAGES) do
		local radio = K.Radio(panel.foot, d.label, function()
			open(d.key)
		end)
		radio.page = d.key
		radio:SetPoint("LEFT", x, 0)
		x = x + 24 + (radio.label:GetStringWidth() or 50) + 10
		panel.switch[#panel.switch + 1] = radio
	end
end

local function update()
	if not AuctionHouseFrame then
		return
	end
	if ns.db and ns.db.ahTab == false then
		hide()
		if holder then
			holder:Hide()
		end
		return
	end
	makeTabs()
	placeTabs()
	holder:Show()
end
ns.UpdateAuctionTab = update

--- Whether a page of the panel is the one showing (the pages ask before they draw).
function ns.AuctionPageShown(key)
	return panel ~= nil and panel:IsShown() and current == key
end

--- Opens a page of Grimoire's at the auction house (the window must be open): "shop", "sell" or "cancel".
function ns.OpenAuctionPage(key)
	if AuctionHouseFrame and holder and holder:IsShown() then
		show(key)
	end
end

ns.On("AUCTION_HOUSE_SHOW", function()
	-- The game loads its auction house window as it opens: the tabs join it a moment later. The window opens again
	-- on the page of Grimoire's it was closed on; closed on one of the game's pages, it opens on the game's.
	C_Timer.After(0, function()
		update()
		if holder and holder:IsShown() and ns.char and ns.char.ahUp and AuctionHouseFrame:IsShown() then
			show(ns.char.ahPage)
		end
	end)
	-- And the tabs' places once more a moment later, for an add-on that hangs its own tab after the window opened.
	C_Timer.After(1, placeTabs)
end)
ns.On("AUCTION_HOUSE_CLOSED", function()
	-- Remembered here only: the game sets its own first page each time the window opens, which is no choice of yours.
	if ns.char then
		ns.char.ahUp = (panel ~= nil and panel:IsShown()) or nil
	end
	hide()
	leftOn = false
end)
ns.On("BAG_UPDATE_DELAYED", function()
	if ns.AuctionPageShown("sell") then
		drawBags()
	end
end)
ns.Listen("AUCTION_POSTED", function()
	if not ns.AuctionPageShown("sell") then
		return
	end
	postedAt = GetTime()
	say("Posted.", 0.4, 0.9, 0.4)
	sell.post:SetText(_G.AUCTION_HOUSE_POST_BUTTON or "Create Auction")
	-- One more look, to show your new auction among the others.
	C_Timer.After(1, function()
		if selected and panel:IsShown() then
			A.Lookup(selected)
		end
	end)
end)
ns.Listen("AUCTION_POST_FAILED", function()
	if ns.AuctionPageShown("sell") then
		say("Not posted: the game's own message says why.", 1, 0.5, 0.4)
		sell.post:SetText(_G.AUCTION_HOUSE_POST_BUTTON or "Create Auction")
	end
end)
ns.Listen("AUCTION_ROWS", function()
	if not sell or current ~= "sell" then
		return
	end
	looking = false
	if selected and not edited then
		local price = A.Suggest(selected.id)
		if price then
			sell.price:SetAmount(price)
		end
	end
	summary()
	drawRows()
end)
ns.Listen("AUCTION", function()
	if panel and panel:IsShown() then
		drawScan()
	end
end)
