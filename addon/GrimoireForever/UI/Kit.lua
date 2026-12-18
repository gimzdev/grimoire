-- The game's own widgets, for Grimoire's pages inside the game's windows (the auction house): its tabs, buttons, input
-- boxes, panels and list lines, made from the game's own templates and art, so those pages look and behave like the
-- rest of the window. Each falls back to a plain widget of the same shape where a client lacks the template or the
-- art, so a page never fails to open over a missing piece.
local _, ns = ...

local K = {}
ns.Kit = K

local WHITE = "Interface\\Buttons\\WHITE8X8"

-- A frame from one of the game's templates; false as the second value when the client has no such template.
local function make(kind, parent, template)
	if template then
		local ok, f = pcall(CreateFrame, kind, nil, parent, template)
		if ok and f then
			return f, true
		end
	end
	return CreateFrame(kind, nil, parent), false
end

local function fontObject(name)
	local f = name and _G[name]
	if type(f) == "table" then
		return f
	end
	return _G.GameFontHighlightSmall or _G.GameFontNormal
end

--- One of the game's atlases on a texture: false when the client has no art by that name (the texture is left alone).
local function atlas(tex, name, useSize)
	local info = C_Texture and C_Texture.GetAtlasInfo
	if tex.SetAtlas and (not info or info(name)) then
		tex:SetAtlas(name, useSize and true or false)
		return true
	end
	return false
end
K.Atlas = atlas

local function sound(kit)
	if PlaySound and SOUNDKIT and SOUNDKIT[kit] then
		PlaySound(SOUNDKIT[kit])
	end
end
K.Sound = sound

--- Text in one of the game's fonts (GameFontNormal: gold labels; GameFontHighlight: white; ...Small; Number14FontWhite:
--- what the auction lists are written in).
function K.Text(parent, font, justify, layer)
	local fs = parent:CreateFontString(nil, layer or "ARTWORK")
	fs:SetFontObject(fontObject(font or "GameFontHighlightSmall"))
	fs:SetJustifyH(justify or "LEFT")
	fs:SetWordWrap(false)
	return fs
end

--- A tooltip for a widget: a title and, under it, a line that wraps.
function K.Tip(frame, title, body)
	frame.tipTitle, frame.tipBody = title, body
	if frame.kitTip then
		return
	end
	frame.kitTip = true
	if frame.SetMotionScriptsWhileDisabled then
		frame:SetMotionScriptsWhileDisabled(true)
	end
	frame:HookScript("OnEnter", function(self)
		if not self.tipTitle then
			return
		end
		GameTooltip:SetOwner(self, "ANCHOR_RIGHT")
		GameTooltip:SetText(self.tipTitle, 1, 1, 1)
		if self.tipBody then
			GameTooltip:AddLine(self.tipBody, 1, 0.82, 0, true)
		end
		GameTooltip:Show()
	end)
	frame:HookScript("OnLeave", function()
		GameTooltip:Hide()
	end)
end

-- Buttons and tabs --------------------------------------------------------------------------------------------------

--- The game's red button.
function K.Button(parent, text, width, onClick)
	local b, native = make("Button", parent, "UIPanelButtonTemplate")
	if not native then
		local bg = b:CreateTexture(nil, "BACKGROUND")
		bg:SetAllPoints()
		bg:SetColorTexture(0.35, 0.05, 0.04, 1)
		b:SetNormalFontObject(fontObject("GameFontNormal"))
		b:SetHighlightFontObject(fontObject("GameFontHighlight"))
		b:SetDisabledFontObject(fontObject("GameFontDisable"))
	end
	b:SetSize(width or 100, 22)
	b:SetText(text)
	if onClick then
		b:SetScript("OnClick", function(self, button)
			sound("IG_MAINMENU_OPTION_CHECKBOX_ON")
			onClick(self, button)
		end)
	end
	return b
end

--- A tab like the ones under the auction house's window. holder: a frame of the add-on's own (the game's tab template
--- lists each tab in its parent's Tabs, which must not be the game's window). SetSelected draws it picked or not.
function K.Tab(holder, text, onClick)
	local tab, native = make("Button", holder, "AuctionHouseFrameTabTemplate")
	if not native then
		tab, native = make("Button", holder, "PanelTabButtonTemplate")
	end
	native = native and tab.Text ~= nil and tab.Left ~= nil and type(PanelTemplates_SelectTab) == "function" and type(PanelTemplates_TabResize) == "function"
	if not native then
		tab:SetHeight(32)
		tab.plain = tab:CreateTexture(nil, "BACKGROUND")
		tab.plain:SetAllPoints()
		tab.plain:SetColorTexture(0.12, 0.11, 0.1, 1)
		tab:SetNormalFontObject(fontObject("GameFontNormalSmall"))
		tab:SetHighlightFontObject(fontObject("GameFontHighlightSmall"))
		tab:SetDisabledFontObject(fontObject("GameFontHighlightSmall"))
	end
	tab:SetText(text)
	if native then
		PanelTemplates_TabResize(tab, 20, nil, 70)
	else
		tab:SetWidth(math.max(70, (tab:GetTextWidth() or 40) + 40))
	end
	tab:SetScript("OnClick", function(self)
		sound("IG_CHARACTER_INFO_TAB")
		onClick(self)
	end)
	function tab:SetSelected(on)
		self.selected = on and true or false
		if native then
			if on then
				PanelTemplates_SelectTab(self)
			else
				PanelTemplates_DeselectTab(self)
			end
		else
			self:SetEnabled(not on)
			self.plain:SetColorTexture(on and 0.22 or 0.12, on and 0.19 or 0.11, on and 0.14 or 0.1, 1)
		end
	end
	tab:SetSelected(false)
	return tab
end

-- Panels and lists ---------------------------------------------------------------------------------------------------

--- An inset panel like the auction house's own, with one of its backgrounds (art: an atlas name).
function K.Panel(parent, art)
	local f, native = make("Frame", parent, "InsetFrameTemplate")
	local bg = native and f.Bg
	if not bg then
		bg = f:CreateTexture(nil, "BACKGROUND")
		bg:SetAllPoints()
		local edge = f:CreateTexture(nil, "BORDER")
		edge:SetColorTexture(0.35, 0.3, 0.2, 0.6)
		edge:SetPoint("TOPLEFT")
		edge:SetPoint("TOPRIGHT")
		edge:SetHeight(1)
	end
	if bg.SetHorizTile then
		bg:SetHorizTile(false)
		bg:SetVertTile(false)
	end
	if art and atlas(bg, art) then
		bg:ClearAllPoints()
		bg:SetPoint("TOPLEFT", 3, -3)
		bg:SetPoint("BOTTOMRIGHT", -3, 3)
	else
		bg:SetColorTexture(0.05, 0.05, 0.06, 0.95)
	end
	f.bg = bg
	return f
end

--- The places of a list's columns across width: defs = { { text, width or nil for the one that fills, justify } }.
--- Returns { { text, x, w, justify } }.
function K.Columns(width, defs)
	local fixed, fill = 0, 0
	for _, d in ipairs(defs) do
		if d[2] then
			fixed = fixed + d[2]
		else
			fill = fill + 1
		end
	end
	local out, x = {}, 0
	for i, d in ipairs(defs) do
		local w = d[2] or math.max(40, math.floor((width - fixed) / math.max(1, fill)))
		out[i] = { text = d[1], x = x, w = w, justify = d[3] or "LEFT" }
		x = x + w
	end
	return out
end

--- The header line of a list: one of the game's column headers per column, at the top of panel. They sort nothing, so
--- they take no mouse.
function K.Headers(panel, columns, left, top)
	local heads = {}
	for i, c in ipairs(columns) do
		local h, native = make("Button", panel, "ColumnDisplayButtonShortTemplate")
		h:SetSize(c.w, 19)
		h:SetPoint("TOPLEFT", (left or 4) + c.x, top or -1)
		if native and h.Text then
			h:SetText(c.text)
			if c.justify == "RIGHT" then
				h.Text:ClearAllPoints()
				h.Text:SetPoint("RIGHT", -8, 0)
			end
		else
			local t = K.Text(h, "GameFontHighlightSmall", c.justify)
			t:SetPoint("LEFT", 8, 0)
			t:SetPoint("RIGHT", -8, 0)
			t:SetText(c.text)
			h.Text = t
		end
		h:EnableMouse(false)
		heads[i] = h
	end
	return heads
end

--- A line of a list, as the auction house draws its own: striped, lit under the mouse, gold when picked.
function K.Row(list)
	local row = CreateFrame("Button", nil, list)
	row:SetHeight(20)
	row.stripe = row:CreateTexture(nil, "BACKGROUND")
	row.stripe:SetAllPoints()
	row.hl = row:CreateTexture(nil, "OVERLAY")
	row.hl:SetAllPoints()
	if not atlas(row.hl, "auctionhouse-ui-row-highlight") then
		row.hl:SetColorTexture(1, 1, 1, 0.08)
	end
	row.hl:SetBlendMode("ADD")
	row.hl:Hide()
	row.sel = row:CreateTexture(nil, "OVERLAY")
	row.sel:SetAllPoints()
	if not atlas(row.sel, "auctionhouse-ui-row-select") then
		row.sel:SetColorTexture(0.95, 0.71, 0.25, 0.25)
	end
	row.sel:SetBlendMode("ADD")
	row.sel:Hide()
	function row:SetStripe(index)
		local odd = (index or 1) % 2 == 1
		if not atlas(self.stripe, odd and "auctionhouse-rowstripe-1" or "auctionhouse-rowstripe-2") then
			self.stripe:SetColorTexture(1, 1, 1, odd and 0.05 or 0.02)
		end
	end
	function row:SetSelected(on)
		self.selected = on and true or false
		self.sel:SetShown(self.selected)
	end
	row:SetScript("OnEnter", function(self)
		self.hl:Show()
		if self.OnHover then
			self:OnHover()
		end
	end)
	row:SetScript("OnLeave", function(self)
		self.hl:Hide()
		GameTooltip:Hide()
	end)
	row:SetStripe(1)
	return row
end

--- A cell of text in a list line, at a column's place.
function K.Cell(row, column, font)
	local t = K.Text(row, font or "Number14FontWhite", column.justify)
	t:SetPoint("LEFT", column.x + 6, 0)
	t:SetWidth(column.w - 12)
	return t
end

-- Money -------------------------------------------------------------------------------------------------------------

local COINS = { "copper", "silver", "gold" }
local COIN_FILE = { copper = "Interface\\MoneyFrame\\UI-CopperIcon", silver = "Interface\\MoneyFrame\\UI-SilverIcon", gold = "Interface\\MoneyFrame\\UI-GoldIcon" }

--- An amount of money the way the auction house writes it: gold, silver and copper in their own columns, each with
--- its coin, right-aligned. SetAmount(copper) shows it; SetAmount(nil, text) shows text instead (grey).
function K.Coins(parent, width)
	local f = CreateFrame("Frame", nil, parent)
	f:SetSize(width or 128, 16)
	local showCopper = not (ns.Auction and ns.Auction.CopperOK and not ns.Auction.CopperOK())
	local x = 0
	for _, key in ipairs(COINS) do
		if key ~= "copper" or showCopper then
			local icon = f:CreateTexture(nil, "ARTWORK")
			icon:SetSize(12, 14)
			icon:SetPoint("RIGHT", -x, 0)
			if not atlas(icon, "coin-" .. key) then
				icon:SetTexture(COIN_FILE[key])
				icon:SetSize(13, 13)
			end
			local text = K.Text(f, "PriceFontWhite", "RIGHT")
			text:SetPoint("RIGHT", icon, "LEFT", -2, 0)
			f[key], f[key .. "Icon"] = text, icon
			x = x + 36
		end
	end
	f.none = K.Text(f, "GameFontDisableSmall", "RIGHT")
	f.none:SetPoint("RIGHT", 0, 0)
	f.none:Hide()
	function f:SetAmount(copper, none)
		local has = type(copper) == "number" and copper >= 0
		self.amount = has and copper or nil
		self.none:SetShown(not has)
		self.none:SetText(not has and (none or "") or "")
		copper = has and math.floor(copper + 0.5) or 0
		local gold, silver = math.floor(copper / 10000), math.floor(copper % 10000 / 100)
		local parts = { gold = gold, silver = silver, copper = copper % 100 }
		for _, key in ipairs(COINS) do
			local text = self[key]
			if text then
				-- As the game shows it: silver and copper always, gold when there is some.
				local on = has and (key ~= "gold" or gold > 0)
				text:SetShown(on)
				self[key .. "Icon"]:SetShown(on)
				if on then
					text:SetText(key == "gold" and BreakUpLargeNumbers and BreakUpLargeNumbers(gold) or tostring(parts[key]))
				end
			end
		end
	end
	f:SetAmount(nil)
	return f
end

--- The auction house's own boxes for a price: gold, silver and, where the house takes it, copper. SetAmount, GetAmount;
--- OnChange(fn(user)) calls fn when the amount changes, user true when the player typed it.
function K.Money(parent)
	local f, native = make("Frame", parent, "LargeMoneyInputFrameTemplate")
	local copperOK = not (ns.Auction and ns.Auction.CopperOK and not ns.Auction.CopperOK())
	native = native and f.GoldBox ~= nil and f.SilverBox ~= nil and f.CopperBox ~= nil and f.SetAmount ~= nil and f.GetAmount ~= nil
	f:SetSize(190, 33)
	local boxes
	if native then
		boxes = { f.GoldBox, f.SilverBox, f.CopperBox }
		if not copperOK then
			-- The template hides copper only from its own key value; the same, by hand.
			f.CopperBox:Hide()
			f.SilverBox:ClearAllPoints()
			f.SilverBox:SetPoint("RIGHT", f.CopperBox, "RIGHT")
		end
	else
		boxes = {}
		local prev
		for i, def in ipairs({ { "g", 6 }, { "s", 2 }, { "c", 2 } }) do
			if i < 3 or copperOK then
				local e = K.Input(f, i == 1 and 70 or 34, true, def[2])
				if prev then
					e:SetPoint("LEFT", prev, "RIGHT", 18, 0)
				else
					e:SetPoint("LEFT", 6, 0)
				end
				local unit = K.Text(f, "GameFontHighlightSmall")
				unit:SetPoint("LEFT", e, "RIGHT", 2, 0)
				unit:SetText(def[1])
				boxes[#boxes + 1] = e
				prev = e
			end
		end
		function f:GetAmount()
			local n = (tonumber(boxes[1]:GetText()) or 0) * 10000 + (tonumber(boxes[2]:GetText()) or 0) * 100
			return n + (boxes[3] and tonumber(boxes[3]:GetText()) or 0)
		end
		function f:SetAmount(amount)
			boxes[1]:SetText(tostring(math.floor(amount / 10000)))
			boxes[2]:SetText(tostring(math.floor(amount % 10000 / 100)))
			if boxes[3] then
				boxes[3]:SetText(tostring(amount % 100))
			end
		end
	end
	f.boxes = boxes
	local setting = false
	local setAmount, getAmount = f.SetAmount, f.GetAmount
	function f:SetAmount(amount)
		setting = true
		local ok, err = pcall(setAmount, self, math.max(0, math.floor((amount or 0) + 0.5)))
		setting = false
		if not ok then
			error(err, 2)
		end
	end
	function f:GetAmount()
		local n = getAmount(self) or 0
		if not copperOK then
			n = n - n % 100
		end
		return n
	end
	function f:OnChange(fn)
		self.changed = fn
	end
	for _, e in ipairs(boxes) do
		e:HookScript("OnTextChanged", function(_, user)
			if f.changed then
				f.changed(user and not setting)
			end
		end)
		e:HookScript("OnEnterPressed", function(self)
			self:ClearFocus()
		end)
	end
	return f
end

-- Input ---------------------------------------------------------------------------------------------------------------

--- A one-line input box in the game's look. numeric: digits only; letters: the most it takes.
function K.Input(parent, width, numeric, letters)
	local e, native = make("EditBox", parent, "InputBoxTemplate")
	if not native then
		local bg = e:CreateTexture(nil, "BACKGROUND")
		bg:SetAllPoints()
		bg:SetColorTexture(0, 0, 0, 0.6)
		e:SetFontObject(fontObject("ChatFontNormal"))
		e:SetScript("OnEscapePressed", function(self)
			self:ClearFocus()
		end)
	end
	e:SetSize(width or 80, 20)
	e:SetAutoFocus(false)
	if numeric then
		e:SetNumeric(true)
	end
	if letters then
		e:SetMaxLetters(letters)
	end
	return e
end

--- The auction house's large number box (its quantity box).
function K.BigInput(parent, width, letters)
	local e, native = make("EditBox", parent, "LargeInputBoxTemplate")
	if not native then
		local bg = e:CreateTexture(nil, "BACKGROUND")
		bg:SetAllPoints()
		bg:SetColorTexture(0, 0, 0, 0.6)
		e:SetFontObject(fontObject("ChatFontNormal"))
		e:SetTextInsets(10, 10, 0, 0)
		e:SetScript("OnEscapePressed", function(self)
			self:ClearFocus()
		end)
	end
	e:SetSize(width or 110, 33)
	e:SetAutoFocus(false)
	e:SetNumeric(true)
	e:SetMaxLetters(letters or 5)
	e:HookScript("OnEnterPressed", function(self)
		self:ClearFocus()
	end)
	return e
end

--- The game's search box: a magnifying glass, grey instructions while empty, a cross to clear it.
function K.Search(parent, width, instructions)
	local e, native = make("EditBox", parent, "SearchBoxTemplate")
	if not native then
		e = K.Input(parent, width)
	end
	e:SetSize(width or 200, 20)
	e:SetAutoFocus(false)
	if e.Instructions and instructions then
		e.Instructions:SetText(instructions)
	end
	return e
end

--- One of the game's round option buttons with its label at the right. SetChecked draws it picked.
function K.Radio(parent, text, onClick)
	local b, native = make("CheckButton", parent, "UIRadioButtonTemplate")
	local label = native and (b.text or b.Text)
	if not label then
		b:SetSize(16, 16)
		local ring = b:CreateTexture(nil, "BACKGROUND")
		ring:SetAllPoints()
		ring:SetColorTexture(0, 0, 0, 0.6)
		local dot = b:CreateTexture(nil, "ARTWORK")
		dot:SetPoint("TOPLEFT", 4, -4)
		dot:SetPoint("BOTTOMRIGHT", -4, 4)
		dot:SetColorTexture(1, 0.82, 0, 1)
		b:SetCheckedTexture(dot)
		label = K.Text(b, "GameFontHighlightSmall")
		label:SetPoint("LEFT", b, "RIGHT", 5, 0)
	end
	label:SetFontObject(fontObject("GameFontHighlightSmall"))
	label:SetText(text)
	b.label = label
	b:SetHitRectInsets(0, -(label:GetStringWidth() or 20) - 6, 0, 0)
	b:SetScript("OnClick", function(self, button)
		sound("IG_MAINMENU_OPTION_CHECKBOX_ON")
		onClick(self, button)
	end)
	return b
end

--- One of the game's tick boxes with its label at the right.
function K.Check(parent, text, onClick)
	local b, native = make("CheckButton", parent, "UICheckButtonTemplate")
	local label = native and (b.Text or b.text)
	if not label then
		local box = b:CreateTexture(nil, "BACKGROUND")
		box:SetAllPoints()
		box:SetColorTexture(0, 0, 0, 0.6)
		local tick = b:CreateTexture(nil, "ARTWORK")
		tick:SetPoint("TOPLEFT", 5, -5)
		tick:SetPoint("BOTTOMRIGHT", -5, 5)
		tick:SetColorTexture(1, 0.82, 0, 1)
		b:SetCheckedTexture(tick)
		label = K.Text(b, "GameFontHighlightSmall")
		label:SetPoint("LEFT", b, "RIGHT", 1, 0)
	end
	b:SetSize(24, 24)
	label:SetFontObject(fontObject("GameFontHighlightSmall"))
	label:SetText(text)
	b.label = label
	b:SetHitRectInsets(0, -(label:GetStringWidth() or 20) - 4, 0, 0)
	b:SetScript("OnClick", function(self, button)
		sound(self:GetChecked() and "IG_MAINMENU_OPTION_CHECKBOX_ON" or "IG_MAINMENU_OPTION_CHECKBOX_OFF")
		onClick(self, button)
	end)
	return b
end

-- Items ---------------------------------------------------------------------------------------------------------------

local function qualityColor(quality)
	local c = ITEM_QUALITY_COLORS and quality and ITEM_QUALITY_COLORS[quality]
	if c and c.r then
		return c.r, c.g, c.b
	end
	local h = ns.QUALITY[quality or 1] or "ffffff"
	return tonumber(h:sub(1, 2), 16) / 255, tonumber(h:sub(3, 4), 16) / 255, tonumber(h:sub(5, 6), 16) / 255
end
K.QualityColor = qualityColor

--- An item slot like a bag's (37 across), drawn from the same art as the game's own: Fill(icon, quality, count)
--- fills it, Fill(nil) empties it; Ring(on) marks it as the one picked. A plain button: the game's own kind of item
--- button brings code of the bags with it, which a page of an add-on has no business running.
function K.ItemSlot(parent)
	local b = CreateFrame("Button", nil, parent)
	b:SetSize(37, 37)
	local frame = b:CreateTexture(nil, "BACKGROUND")
	frame:SetTexture("Interface\\Buttons\\UI-Quickslot2")
	frame:SetSize(64, 64)
	frame:SetPoint("CENTER", 0, -1)
	b.icon = b:CreateTexture(nil, "BORDER")
	b.icon:SetAllPoints()
	b.Count = K.Text(b, "NumberFontNormal", "RIGHT", "OVERLAY")
	b.Count:SetPoint("BOTTOMRIGHT", -5, 2)
	b.Count:Hide()
	b.IconBorder = b:CreateTexture(nil, "OVERLAY")
	b.IconBorder:SetTexture("Interface\\Common\\WhiteIconFrame")
	b.IconBorder:SetSize(37, 37)
	b.IconBorder:SetPoint("CENTER")
	b.IconBorder:Hide()
	b:SetHighlightTexture("Interface\\Buttons\\ButtonHilight-Square")
	local hl = b:GetHighlightTexture()
	if hl then
		hl:SetBlendMode("ADD")
	end
	b:SetPushedTexture("Interface\\Buttons\\UI-Quickslot-Depress")
	b.ring = b:CreateTexture(nil, "OVERLAY")
	b.ring:SetPoint("TOPLEFT", -2, 2)
	b.ring:SetPoint("BOTTOMRIGHT", 2, -2)
	b.ring:SetTexture("Interface\\Buttons\\CheckButtonHilight")
	b.ring:SetVertexColor(1, 0.82, 0, 1)
	b.ring:SetBlendMode("ADD")
	b.ring:Hide()
	function b:Fill(icon, quality, count)
		self.icon:SetTexture(icon)
		local n = tonumber(count) or 0
		self.Count:SetText(n > 1 and tostring(n) or "")
		self.Count:SetShown(n > 1)
		if icon and quality and quality >= 2 then
			self.IconBorder:SetVertexColor(qualityColor(quality))
			self.IconBorder:Show()
		else
			self.IconBorder:Hide()
		end
	end
	function b:Ring(on)
		self.ring:SetShown(on and true or false)
	end
	return b
end

--- The auction house's large item slot (54 across), with its empty look. Fill(icon, quality) / Fill(nil).
function K.BigSlot(parent)
	local b, native = make("Button", parent, "GiantItemButtonTemplate")
	native = native and b.Icon ~= nil
	if not native then
		b:SetSize(54, 54)
		local back = b:CreateTexture(nil, "BACKGROUND")
		back:SetAllPoints()
		back:SetColorTexture(0, 0, 0, 0.5)
		b.Icon = b:CreateTexture(nil, "BORDER")
		b.Icon:SetPoint("TOPLEFT", 2, -2)
		b.Icon:SetPoint("BOTTOMRIGHT", -2, 2)
	end
	b:RegisterForClicks("LeftButtonUp", "RightButtonUp")
	function b:Fill(icon, quality)
		self.Icon:SetTexture(icon)
		self.Icon:SetShown(icon ~= nil)
		if self.IconBorder then
			if icon and quality and quality >= 2 then
				self.IconBorder:SetVertexColor(qualityColor(quality))
				self.IconBorder:Show()
			else
				self.IconBorder:Hide()
			end
		end
	end
	b:Fill(nil)
	return b
end

--- The small icon of a list line (14 across), with the auction house's thin border in the item's quality colour.
function K.SmallIcon(row, x)
	local icon = row:CreateTexture(nil, "ARTWORK")
	icon:SetSize(14, 14)
	icon:SetPoint("LEFT", x or 6, 0)
	local border = row:CreateTexture(nil, "OVERLAY")
	border:SetSize(16, 16)
	border:SetPoint("CENTER", icon, "CENTER")
	if not atlas(border, "auctionhouse-itemicon-small-border") then
		border:SetTexture(WHITE)
		border:SetAlpha(0)
	end
	icon.border = border
	function icon:Fill(texture, quality)
		self:SetTexture(texture)
		self.border:SetVertexColor(qualityColor(quality or 1))
	end
	return icon
end
