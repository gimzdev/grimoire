-- A damage meter in a tab of the chat window: who did how much, this fight or over all of them, as bars in each
-- class's colour, where the chat's lines are. The numbers are the game's own (C_DamageMeter, the data behind its
-- Damage Meter window): an add-on may no longer read the combat log, and in a fight the game hands these numbers over
-- as values an add-on can show but not read. So nothing here adds, compares or sorts them: each is passed straight to
-- the text and the bar that draw it, in the order the game gives the list.
--
-- The tab sits after the chat window's last tab and looks like one, but it is Grimoire's own button, and the meter is
-- Grimoire's own frame over the chat's place: the chat's windows are not added to or changed (a real chat window made by
-- an add-on runs the chat's code as the add-on, which is how typed commands get blocked). While the meter is up the
-- chat's lines are only made unseen, and come back with any chat tab.
--
-- The meter stands in the chat tabs' layer, one above the chat windows', and takes the mouse over all of its place.
-- A chat window is raised over everything in its own layer each time something of it is clicked, it has a button
-- under all of it that takes every click when it is not the window last typed in, and its unseen lines keep their
-- links: a meter in that layer, or one that let clicks through, loses its clicks to the chat behind it.
-- What is counted, which fights and the reset are the three words of the top line, and a right-click on the tab
-- offers the same in the game's own menu.
local _, ns = ...
local K = ns.Kit

local M = {}
ns.Meter = M

local DM = C_DamageMeter
local ROW, GAP, HEAD = 18, 1, 24
local EVERY = 0.5 -- seconds between two readings while the meter shows

local frame, tab
local rows = {}
local offset = 0
local dimmed -- the chat window whose lines are unseen while the meter is up
local armedAt -- when Reset was first clicked: a second click within three seconds resets

local function plain(v)
	return v ~= nil and not (issecretvalue and issecretvalue(v))
end

-- What can be shown: { key, type, label, rate } (rate: with the amount a second beside the total).
local function views()
	local T = Enum and Enum.DamageMeterType
	local out = {}
	if not T then
		return out
	end
	local function add(key, value, label, rate)
		if value ~= nil then
			out[#out + 1] = { key = key, type = value, label = label, rate = rate }
		end
	end
	add("damage", T.DamageDone, _G.DAMAGE_METER_TYPE_DAMAGE_DONE or "Damage Done", true)
	add("healing", T.HealingDone, _G.DAMAGE_METER_TYPE_HEALING_DONE or "Healing Done", true)
	add("taken", T.DamageTaken, _G.DAMAGE_METER_TYPE_DAMAGE_TAKEN or "Damage Taken", true)
	add("interrupts", T.Interrupts, _G.DAMAGE_METER_TYPE_INTERRUPTS or "Interrupts", false)
	add("dispels", T.Dispels, _G.DAMAGE_METER_TYPE_DISPELS or "Dispels", false)
	return out
end

local function state()
	if not ns.char then
		return {}
	end
	if type(ns.char.meter) ~= "table" then
		ns.char.meter = {}
	end
	return ns.char.meter
end

local function view()
	local list = views()
	local want = state().view
	for _, v in ipairs(list) do
		if v.key == want then
			return v, list
		end
	end
	return list[1], list
end

--- Whether the game has meter data to give, and why not.
function M.Available()
	if not (DM and DM.GetCombatSessionFromType and Enum and Enum.DamageMeterType and Enum.DamageMeterSessionType) then
		return false, "This client keeps no damage meter."
	end
	if DM.IsDamageMeterAvailable then
		local ok, on, why = pcall(DM.IsDamageMeterAvailable)
		if ok and plain(on) and on == false then
			return false, (plain(why) and type(why) == "string" and why ~= "" and why) or "The game's damage meter is off."
		end
	end
	return true
end

-- Drawing a line. Its numbers may be ones an add-on cannot read: they go to the calls that take them, and a call
-- that fails leaves that part of the line empty.
local function both(fs, total, rate)
	fs:SetFormattedText("%s (%s)", AbbreviateLargeNumbers(total), AbbreviateLargeNumbers(rate))
end
local function one(fs, total)
	fs:SetText(AbbreviateLargeNumbers(total))
end
local function fill(bar, max, total)
	bar:SetMinMaxValues(0, max)
	bar:SetValue(total)
end

local function drawRow(row, s, index, max, rate)
	row.rank:SetText(index .. ".")
	if not pcall(row.name.SetText, row.name, s.name) then
		row.name:SetText("")
	end
	local class = plain(s.classFilename) and s.classFilename or nil
	local c = class and RAID_CLASS_COLORS and RAID_CLASS_COLORS[class]
	if c then
		row.bar:SetStatusBarColor(c.r, c.g, c.b, 0.9)
	else
		row.bar:SetStatusBarColor(0.55, 0.55, 0.55, 0.9)
	end
	if not pcall(fill, row.bar, max, s.totalAmount) then
		row.bar:SetMinMaxValues(0, 1)
		row.bar:SetValue(0)
	end
	if not (rate and pcall(both, row.value, s.totalAmount, s.amountPerSecond)) and not pcall(one, row.value, s.totalAmount) then
		row.value:SetText("")
	end
	-- Your own line: its number in gold.
	local me = plain(s.isLocalPlayer) and s.isLocalPlayer == true
	row.rank:SetFontObject(me and GameFontNormalSmall or GameFontHighlightSmall)
end

local function newRow(slot)
	local row = CreateFrame("Frame", nil, frame)
	row:SetHeight(ROW)
	row:SetPoint("TOPLEFT", 2, -HEAD - (slot - 1) * (ROW + GAP))
	row:SetPoint("TOPRIGHT", -2, -HEAD - (slot - 1) * (ROW + GAP))
	row.rank = K.Text(row, "GameFontHighlightSmall", "RIGHT")
	row.rank:SetPoint("LEFT", 0, 0)
	row.rank:SetWidth(20)
	local bar = CreateFrame("StatusBar", nil, row)
	bar:SetPoint("TOPLEFT", 24, 0)
	bar:SetPoint("BOTTOMRIGHT", 0, 0)
	bar:SetStatusBarTexture("Interface\\TargetingFrame\\UI-StatusBar")
	bar:SetMinMaxValues(0, 1)
	bar:SetValue(0)
	local back = bar:CreateTexture(nil, "BACKGROUND")
	back:SetAllPoints()
	back:SetColorTexture(0, 0, 0, 0.35)
	row.bar = bar
	row.value = K.Text(bar, "GameFontHighlight", "RIGHT", "OVERLAY")
	row.value:SetPoint("RIGHT", -4, 0)
	row.name = K.Text(bar, "GameFontHighlight", "LEFT", "OVERLAY")
	row.name:SetPoint("LEFT", 4, 0)
	row.name:SetPoint("RIGHT", row.value, "LEFT", -8, 0)
	rows[slot] = row
	return row
end

local function note(text)
	frame.note:SetText(text or "")
	frame.note:SetShown(text ~= nil and text ~= "")
end

local function drawHead()
	local v = view()
	frame.what:SetText(v and v.label or "")
	frame.when:SetText(state().overall and (_G.DAMAGE_METER_OVERALL_SESSION or "Overall") or (_G.DAMAGE_METER_CURRENT_SESSION or "Current"))
	frame.reset:SetText(armedAt and "Reset?" or "Reset")
end

local function draw()
	if armedAt and GetTime() - armedAt > 3 then
		armedAt = nil
	end
	drawHead()
	local ok, why = M.Available()
	local v = view()
	local sources, session
	if ok and v then
		local S = Enum.DamageMeterSessionType
		local got, data = pcall(DM.GetCombatSessionFromType, state().overall and S.Overall or S.Current, v.type)
		session = got and type(data) == "table" and data or nil
		sources = session and type(session.combatSources) == "table" and session.combatSources or nil
	end
	local n = sources and #sources or 0
	if n == 0 then
		for _, row in ipairs(rows) do
			row:Hide()
		end
		note(not ok and why or (state().overall and "Nothing yet." or "No fight yet."))
		return
	end
	note(nil)
	local room = math.max(1, math.floor(((frame:GetHeight() or 0) - HEAD - 2) / (ROW + GAP)))
	offset = math.max(0, math.min(offset, n - room))
	-- Your own line stays in sight: when it is further down than the list shows, it takes the last place.
	local mine
	for i = 1, n do
		local me = sources[i].isLocalPlayer
		if plain(me) and me == true then
			mine = i
			break
		end
	end
	for slot = 1, room do
		local index = offset + slot
		if slot == room and mine and mine > index then
			index = mine
		end
		local s = sources[index]
		local row = rows[slot] or newRow(slot)
		if s then
			drawRow(row, s, index, session.maxAmount, v.rate)
			row:Show()
		else
			row:Hide()
		end
	end
	for slot = room + 1, #rows do
		rows[slot]:Hide()
	end
end

-- Empties the game's meter: every fight it kept.
local function reset()
	armedAt = nil
	if DM and DM.ResetAllCombatSessions then
		pcall(DM.ResetAllCombatSessions)
	end
end

-- Reads the game's numbers and draws them. Should the game refuse a reading, the meter says so and stays quiet: no
-- error twice a second.
local function refresh()
	if not (frame and frame:IsShown()) then
		return
	end
	if not pcall(draw) then
		for _, row in ipairs(rows) do
			row:Hide()
		end
		note("The game is not giving its numbers right now.")
	end
end
M.Refresh = refresh

-- A word in the meter's top line that is clicked: no art, gold like a chat tab's name, white under the mouse.
local function word(parent, tipTitle, tipBody, onClick)
	local b = CreateFrame("Button", nil, parent)
	b:SetHeight(HEAD - 6)
	local fs = K.Text(b, "GameFontNormalSmall")
	fs:SetPoint("LEFT", 3, 0)
	b.label = fs
	b:RegisterForClicks("LeftButtonUp", "RightButtonUp")
	function b:SetText(text)
		self.label:SetText(text)
		self:SetWidth((self.label:GetStringWidth() or 30) + 8)
	end
	b:SetScript("OnEnter", function(self)
		self.label:SetTextColor(1, 1, 1)
		GameTooltip:SetOwner(self, "ANCHOR_TOPLEFT")
		GameTooltip:SetText(tipTitle, 1, 1, 1)
		GameTooltip:AddLine(tipBody, 1, 0.82, 0, true)
		GameTooltip:Show()
	end)
	b:SetScript("OnLeave", function(self)
		self.label:SetTextColor(1, 0.82, 0)
		GameTooltip:Hide()
	end)
	b:SetScript("OnClick", function(self, button)
		K.Sound("IG_MAINMENU_OPTION_CHECKBOX_ON")
		onClick(button)
		refresh()
	end)
	return b
end

local function chatHost()
	local dock = GENERAL_CHAT_DOCK
	return (dock and dock.primary) or ChatFrame1
end

local function build()
	local host = chatHost()
	frame = CreateFrame("Frame", "GrimoireForeverMeter", UIParent)
	frame:SetAllPoints(host)
	-- In the chat tabs' layer, under them, over the chat windows whatever level they were raised to; every click on
	-- its place is its own, and the wheel moves its list.
	frame:SetFrameStrata("MEDIUM")
	frame:SetFrameLevel(1)
	frame:EnableMouse(true)
	frame:EnableMouseWheel(true)
	local back = frame:CreateTexture(nil, "BACKGROUND")
	back:SetAllPoints()
	back:SetColorTexture(0, 0, 0, 0.3)
	frame.what = word(frame, "What is counted", "Click for the next: damage done, healing done, damage taken, interrupts, dispels. Right-click for the one before.", function(button)
		local v, list = view()
		for i, entry in ipairs(list) do
			if entry == v then
				local step = button == "RightButton" and -1 or 1
				state().view = list[(i - 1 + step) % #list + 1].key
			end
		end
		offset = 0
	end)
	frame.what:SetPoint("TOPLEFT", 3, -4)
	frame.when = word(frame, "Which fights", "Click to change between this fight and all of them.", function()
		state().overall = not state().overall or nil
		offset = 0
	end)
	frame.when:SetPoint("LEFT", frame.what, "RIGHT", 10, 0)
	frame.reset = word(frame, "Reset", "Empties the game's damage meter: every fight it kept. Click twice.", function()
		if armedAt and GetTime() - armedAt <= 3 then
			reset()
		else
			armedAt = GetTime()
		end
	end)
	frame.reset:SetPoint("TOPRIGHT", -3, -4)
	frame.note = K.Text(frame, "GameFontDisable", "CENTER")
	frame.note:SetPoint("LEFT", 12, -8)
	frame.note:SetPoint("RIGHT", -12, -8)
	frame.note:SetWordWrap(true)
	frame:SetScript("OnMouseWheel", function(_, delta)
		offset = math.max(0, offset - delta)
		refresh()
	end)
	local since = 0
	frame:SetScript("OnUpdate", function(_, elapsed)
		since = since + elapsed
		if since >= EVERY then
			since = 0
			refresh()
		end
	end)
	frame:SetScript("OnShow", refresh)
	frame:Hide()
end

-- The chat's own lines, unseen while the meter is up and back after: their look only, nothing of the chat is changed.
local function lines(chatFrame, seen)
	local holder = chatFrame and chatFrame.FontStringContainer
	if holder and holder.SetAlpha then
		pcall(holder.SetAlpha, holder, seen and 1 or 0)
	end
end

local function selectedChat()
	local dock = GENERAL_CHAT_DOCK
	return (dock and dock.selected) or ChatFrame1
end

local function chatTabOf(chatFrame)
	local name = chatFrame and chatFrame.GetName and chatFrame:GetName()
	return name and _G[name .. "Tab"] or nil
end

-- The picked look of a chat tab: its three lit pieces.
local function lit(chatTab, on)
	if not chatTab then
		return
	end
	for _, key in ipairs({ "ActiveLeft", "ActiveMiddle", "ActiveRight" }) do
		local piece = chatTab[key]
		if piece and piece.SetShown then
			piece:SetShown(on)
		end
	end
end

--- Whether the meter is the tab that is up.
function M.Shown()
	return frame ~= nil and frame:IsShown()
end

--- Puts the chat back: the meter away, the chat's lines and its picked tab as they were.
function M.Close()
	if dimmed then
		lines(dimmed, true)
		if dimmed == selectedChat() then
			lit(chatTabOf(dimmed), true)
		end
		dimmed = nil
	end
	if frame then
		frame:Hide()
	end
	if tab then
		lit(tab, false)
	end
end

--- Shows the meter where the chat's lines are.
function M.Open()
	if not tab then
		return
	end
	if not frame then
		build()
	end
	M.Close()
	dimmed = selectedChat()
	lines(dimmed, false)
	lit(chatTabOf(dimmed), false)
	lit(tab, true)
	offset = 0
	frame:Show()
end

-- The tab's place: after the chat window's last tab, in its layer.
local function place()
	if not tab then
		return
	end
	local dock = GENERAL_CHAT_DOCK
	local list = dock and type(dock.DOCKED_CHAT_FRAMES) == "table" and dock.DOCKED_CHAT_FRAMES
	local last = chatTabOf(list and list[#list] or ChatFrame1)
	if not last then
		tab:Hide()
		return
	end
	if tab.after ~= last then
		tab.after = last
		tab:ClearAllPoints()
		tab:SetPoint("BOTTOMLEFT", last, "BOTTOMRIGHT", 1, 0)
		tab:SetFrameStrata(last:GetFrameStrata() or "MEDIUM")
		tab:SetFrameLevel(last:GetFrameLevel() or 1)
	end
	tab:Show()
end

-- The top line's choices in the game's own menu, on a right-click of the tab (a chat tab has its menu there too).
-- A choice made there shows the meter. False when this client has no such menu.
local function menu(owner)
	if not (type(MenuUtil) == "table" and MenuUtil.CreateContextMenu) then
		return false
	end
	local function show()
		offset = 0
		if M.Shown() then
			refresh()
		else
			M.Open()
		end
	end
	return (pcall(MenuUtil.CreateContextMenu, owner, function(_, root)
		root:CreateTitle("Damage meter")
		local _, list = view()
		for _, entry in ipairs(list) do
			root:CreateRadio(entry.label, function(key)
				local v = view()
				return v ~= nil and v.key == key
			end, function(key)
				state().view = key
				show()
			end, entry.key)
		end
		root:CreateDivider()
		local function isOverall(want)
			return (state().overall and true or false) == want
		end
		local function setOverall(want)
			state().overall = want or nil
			show()
		end
		root:CreateRadio(_G.DAMAGE_METER_CURRENT_SESSION or "Current", isOverall, setOverall, false)
		root:CreateRadio(_G.DAMAGE_METER_OVERALL_SESSION or "Overall", isOverall, setOverall, true)
		root:CreateDivider()
		-- Two steps, as the word in the top line takes two clicks.
		local sub = root:CreateButton("Reset")
		sub:CreateButton("Empty the game's meter", function()
			reset()
			refresh()
		end)
	end))
end

local function makeTab()
	local ok, b = pcall(CreateFrame, "Button", "GrimoireForeverMeterTab", UIParent, "ChatTabArtTemplate")
	if not (ok and b) then
		b = CreateFrame("Button", "GrimoireForeverMeterTab", UIParent)
		b:SetSize(64, 32)
		local bg = b:CreateTexture(nil, "BACKGROUND")
		bg:SetPoint("TOPLEFT", 0, -6)
		bg:SetPoint("BOTTOMRIGHT", 0, 0)
		bg:SetColorTexture(0, 0, 0, 0.5)
	end
	local text = K.Text(b, "GameFontNormalSmall", "CENTER")
	text:SetPoint("CENTER", 0, -5)
	text:SetText("Damage")
	b.Text = text
	b:SetWidth(math.max(54, (text:GetStringWidth() or 40) + 30))
	b:RegisterForClicks("LeftButtonUp", "RightButtonUp")
	b:SetScript("OnClick", function(self, button)
		K.Sound("U_CHAT_SCROLL_BUTTON")
		if button == "RightButton" and menu(self) then
			return
		end
		if not M.Shown() then
			M.Open()
		end
	end)
	b:SetScript("OnEnter", function(self)
		GameTooltip:SetOwner(self, "ANCHOR_TOPLEFT")
		GameTooltip:SetText("Damage meter", 1, 1, 1)
		GameTooltip:AddLine("Grimoire's, from the game's own numbers. Any chat tab brings the chat back.", 1, 0.82, 0, true)
		GameTooltip:AddLine("Right-click: what is counted, which fights, reset.", 0.4, 0.9, 0.4, true)
		GameTooltip:Show()
	end)
	b:SetScript("OnLeave", function()
		GameTooltip:Hide()
	end)
	tab = b
	lit(tab, false)
	-- The tab fades in and out with the chat's own: its strength is read off the chat's picked tab.
	local since = 0
	b:SetScript("OnUpdate", function(self, elapsed)
		since = since + elapsed
		if since < 0.1 then
			return
		end
		since = 0
		local chatTab = chatTabOf(selectedChat())
		local a = chatTab and chatTab:GetAlpha()
		a = plain(a) and type(a) == "number" and a or 1
		self:SetAlpha(M.Shown() and a or math.max(0.2, a * 0.55))
	end)
end

local hooked = false
local function hook()
	if hooked then
		return
	end
	hooked = true
	-- A click on a chat tab (not the right-click that opens its menu) brings the chat back.
	if type(FCF_Tab_OnClick) == "function" then
		hooksecurefunc("FCF_Tab_OnClick", function(_, button)
			if button ~= "RightButton" and M.Shown() then
				M.Close()
			end
		end)
	end
	-- The chat window lays its tabs out again: ours follows the last, and the picked look stays ours while we are up.
	if type(FCFDock_UpdateTabs) == "function" then
		hooksecurefunc("FCFDock_UpdateTabs", function()
			if not tab or not tab:IsShown() then
				return
			end
			place()
			if M.Shown() then
				if dimmed ~= selectedChat() then
					M.Close() -- another chat window was picked some other way
				else
					lit(chatTabOf(dimmed), false)
				end
			end
		end)
	end
end

--- Shows the tab, or takes it away, as Options say.
function M.Update()
	-- Wherever the game has the meter's calls, the tab is there: when the game's meter is off, the meter says so.
	local has = DM and DM.GetCombatSessionFromType and Enum and Enum.DamageMeterType and Enum.DamageMeterSessionType
	local on = ns.db and ns.db.meterTab ~= false and has and chatTabOf(ChatFrame1) ~= nil
	if not on then
		M.Close()
		if tab then
			tab:Hide()
		end
		return
	end
	if not tab then
		makeTab()
		hook()
	end
	place()
end
ns.UpdateMeterTab = M.Update

ns.On("PLAYER_ENTERING_WORLD", function()
	-- The chat window is laid out as the character enters the world: the tab joins it just after (and once more a
	-- little later, should the chat have been slow).
	C_Timer.After(1, M.Update)
	C_Timer.After(5, M.Update)
end)
-- The meter reads the game's numbers twice a second while it shows (the game changes them far more often in a fight);
-- a reset is drawn at once. A client without the event keeps the readings.
pcall(ns.On, "DAMAGE_METER_RESET", function()
	if M.Shown() then
		refresh()
	end
end)
