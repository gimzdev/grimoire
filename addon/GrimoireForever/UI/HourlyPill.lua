-- The pill for experience and gold per hour (Hourly.lua): a picture and one line, the rate of the count so far. A click
-- turns it from experience to gold and back; a right-click begins the count again; drag it anywhere (its tooltip steps
-- aside while a button is held on it). The tooltip has both rates, what was gained and how long the count has run;
-- under the gold, the coin and the loot it is made of, the three drops worth most and where their prices come from.
-- Options or /grim hour turns it on and off.
local _, ns = ...
local UI = ns.UI
local H = ns.Hourly

local pill

local function on()
	return ns.db ~= nil and H.On()
end

local itemInfo = (C_Item and C_Item.GetItemInfo) or GetItemInfo
local DROPS = 3 -- the drops named under the loot

--- Where the loot's prices come from, in a sentence: the last full scan of the auction house and its age, the prices
--- seen there without one, or the vendor alone.
local function priced()
	local book = ns.Auction and ns.Auction.Book and ns.Auction.Book()
	local full = book and book.full
	if type(full) == "number" then
		local days = math.floor(math.max(0, time() - full) / 86400)
		local when = days == 0 and "today" or days == 1 and "yesterday" or (days .. " days ago")
		return "Loot counts at its auction price in your scan of " .. when .. ", or at what a vendor pays."
	elseif book and type(book.p) == "table" and next(book.p) ~= nil then
		return "Loot counts at the auction price you last saw for it, or at what a vendor pays."
	end
	return "Loot counts at what a vendor pays. A full scan at the auction house gives it auction prices."
end

local function tooltip(self)
	local c = H.Count()
	if not c then
		return
	end
	local grey, quiet = { 0.64, 0.62, 0.58 }, { 0.47, 0.45, 0.42 }
	local lines = {}
	lines[#lines + 1] = { "Counting for " .. H.Span(c.played) .. ".", 1, 1, 1 }
	if c.played < H.WARM then
		lines[#lines + 1] = { "The rates come after the first minute.", grey[1], grey[2], grey[3] }
	end
	lines[#lines + 1] = " "
	if H.Levels() then
		local xp = ns.Hex(ns.HEX.xp, H.Short(c.xp) .. " experience")
		lines[#lines + 1] = { xp .. (c.xpRate and ("   " .. H.Short(c.xpRate) .. " an hour") or ""), 1, 1, 1, true }
		local left = H.ToLevel()
		if left then
			lines[#lines + 1] = { "Next level in " .. H.Span(left) .. " at this pace.", grey[1], grey[2], grey[3] }
		end
	else
		lines[#lines + 1] = { "This character gains no more experience.", grey[1], grey[2], grey[3] }
	end
	lines[#lines + 1] = " "
	lines[#lines + 1] = { "Gold   " .. H.Coins(c.gold) .. (c.goldRate and ("   " .. H.Coins(c.goldRate, true) .. " an hour") or ""), 1, 1, 1, true }
	if c.loot > 0 then
		lines[#lines + 1] = { "Coin " .. H.Coins(c.net) .. ", loot " .. H.Coins(c.loot) .. ".", grey[1], grey[2], grey[3] }
	end
	if c.spent > 0 then
		lines[#lines + 1] = { "Earned " .. H.Coins(c.earned) .. ", spent " .. H.Coins(c.spent) .. ".", grey[1], grey[2], grey[3] }
	end
	if c.loot > 0 then
		-- the drops worth most, so the number can be checked against what dropped
		for _, e in ipairs(H.Loot(DROPS)) do
			local name = itemInfo and itemInfo(e.id)
			name = type(name) == "string" and not (issecretvalue and issecretvalue(name)) and name or ("item " .. e.id)
			lines[#lines + 1] = { e.n .. " " .. name .. "   " .. H.Coins(e.sum), quiet[1], quiet[2], quiet[3], true }
		end
		lines[#lines + 1] = { priced(), quiet[1], quiet[2], quiet[3] }
	end
	if c.moved > 0 then
		lines[#lines + 1] = { "Not counted: " .. H.Coins(c.moved) .. " taken from the mailbox.", quiet[1], quiet[2], quiet[3] }
	end
	lines[#lines + 1] = " "
	lines[#lines + 1] = { (H.Levels() and "Click: experience or gold. " or "") .. "Right-click: begin the count again. Drag to move. /grim hour turns it off.", quiet[1], quiet[2], quiet[3] }
	UI.TextTooltip(self, "This session", lines, "ANCHOR_BOTTOM")
end

local ICON = { xp = "Interface\\Icons\\INV_Misc_Book_11", gold = "Interface\\Icons\\INV_Misc_Coin_01" }

local function draw()
	if not pill then
		return
	end
	local c = H.Count()
	if not c then
		return
	end
	local view = H.View() == "xp" and "xp" or "gold"
	pill.view = view
	local rate = view == "xp" and c.xpRate or c.goldRate
	pill.icon:SetIcon(ICON[view])
	if rate then
		pill.value:SetText(view == "xp" and H.Short(rate) or H.Plain(rate, true))
		local color = (view == "gold" and rate < 0) and ns.RGB.red or ns.RGB.white
		pill.value:SetTextColor(color[1], color[2], color[3])
		pill.label:SetText(view == "xp" and "XP an hour" or "an hour")
	else
		-- the first minute: no rate yet, say when it comes
		pill.value:SetText("")
		pill.label:SetText("rate in " .. math.max(1, math.ceil(H.WARM - c.played)) .. " s")
	end
	local gap = rate and 5 or 0
	pill.label:ClearAllPoints()
	pill.label:SetPoint("LEFT", pill.value, "RIGHT", gap, 0)
	pill:SetWidth(math.ceil(UI.TextWidth(pill.value) + gap + UI.TextWidth(pill.label)) + 45)
end

local function remember(f)
	local x, y = f:GetCenter()
	if not (x and y) then
		return
	end
	local s = f:GetEffectiveScale() / UIParent:GetEffectiveScale()
	ns.db.hourlyPos = { math.floor(x * s + 0.5), math.floor(y * s + 0.5) }
	f:ClearAllPoints()
	f:SetPoint("CENTER", UIParent, "BOTTOMLEFT", ns.db.hourlyPos[1], ns.db.hourlyPos[2])
end

local function build()
	local f = CreateFrame("Frame", "GrimoireForeverHourly", UIParent)
	f:SetSize(130, 28)
	f:SetFrameStrata("MEDIUM")
	f:SetClampedToScreen(true)
	f:SetMovable(true)
	f:EnableMouse(true)
	f:RegisterForDrag("LeftButton")
	if f.SetDontSavePosition then
		f:SetDontSavePosition(true)
	end
	local pos = ns.db.hourlyPos
	if pos and pos[1] then
		f:SetPoint("CENTER", UIParent, "BOTTOMLEFT", pos[1], pos[2])
	else
		-- Until you move it: under the place of Sayge's timer, at the top of the screen, a little left of the middle.
		f:SetPoint("TOP", UIParent, "TOP", -120, -46)
	end
	-- The same chip as Sayge's timer: a picture, the number, a quiet word after it.
	f.surface = UI.Surface(f, 14, { 0.08, 0.085, 0.1, 0.92 }, { 1, 1, 1, 0.1 })
	f.icon = UI.Icon(f, 20)
	f.icon:SetPoint("LEFT", 5, 0)
	f.value = UI.Text(f, 12, ns.RGB.white, { weight = "bold" })
	f.value:SetPoint("LEFT", f.icon, "RIGHT", 7, 0)
	f.label = UI.Text(f, 11, ns.RGB.mist, { weight = "medium" })
	f.label:SetPoint("LEFT", f.value, "RIGHT", 5, 0)
	-- A button held on the pill is a drag about to begin, or a click: the tooltip steps aside so the place it is moved
	-- to stays in view, and comes back when the button is let go.
	f:SetScript("OnMouseDown", function(self)
		self.held = true
		GameTooltip:Hide()
	end)
	f:SetScript("OnDragStart", function(self)
		self.dragged = true
		GameTooltip:Hide()
		self:StartMoving()
	end)
	f:SetScript("OnDragStop", function(self)
		self:StopMovingOrSizing()
		self.held = nil
		-- the drag is over here: the game does not always send the button's release to OnMouseUp after a drag, and the
		-- next click would be taken for it
		self.dragged = nil
		self.dropped = GetTime()
		remember(self)
		if self:IsMouseOver() then
			tooltip(self)
		end
	end)
	f:SetScript("OnMouseUp", function(self, button)
		self.held = nil
		-- the button let go at the end of a drag is no click, whichever of the two the game tells first
		local dragged = self.dragged or (self.dropped and GetTime() - self.dropped < 0.05)
		self.dragged = nil
		self.dropped = nil
		if dragged then
			return
		end
		if button == "RightButton" then
			H.Begin()
			ns.Print("the count per hour begins again.")
		elseif button == "LeftButton" then
			H.Switch()
		end
		draw()
		if self:IsMouseOver() then
			tooltip(self)
		end
	end)
	f:SetScript("OnEnter", function(self)
		if not self.held then
			tooltip(self)
		end
	end)
	f:SetScript("OnLeave", function()
		GameTooltip:Hide()
	end)
	local since = 0
	f:SetScript("OnUpdate", function(self, elapsed)
		since = since + elapsed
		if since < 1 then
			return
		end
		since = 0
		draw()
		if not self.held and self:IsMouseOver() and GameTooltip:IsOwned(self) then
			tooltip(self)
		end
	end)
	return f
end

local function show()
	pill = pill or build()
	draw()
	pill:Show()
end

--- Shows or hides the pill, and starts or stops the count, as the setting says.
function ns.UpdateHourly()
	if not ns.db then
		return
	end
	H.Update()
	if on() then
		show()
	elseif pill then
		pill:Hide()
	end
end

-- The count changed, began again, or was turned on or off by a command.
ns.Listen("HOURLY", function()
	if not on() then
		if pill then
			pill:Hide()
		end
	elseif H.Count() then
		show()
	end
end)
ns.Listen("LOGIN", ns.UpdateHourly)
