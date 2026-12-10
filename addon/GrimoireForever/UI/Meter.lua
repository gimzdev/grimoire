-- A damage meter in a tab of the chat window: who did how much, this fight, over all of them, or in any fight the
-- game has kept since its meter was last reset, as bars in each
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
--
-- The top line is three pieces of text and no art: what is counted and which fights, each with a small chevron, are
-- the game's own dropdown buttons bare of their art (Blizzard_Menu's: a press opens the game's menu under the text),
-- and Reset stands at the right end. A right-click on the tab offers the same in the game's own menu. On a client
-- without those buttons the two are words that a click moves to the next choice. Which fights: this one, all of
-- them, then every fight the game has kept since the last reset, newest first, by the game's name for it and how
-- long it lasted. A kept fight's name stands in the top line while it is shown, cut to the room the line has.
--
-- The look stands between two that were tried: text as large as a large chat's (18) on bars with no room between
-- them shouted, and small text on pale bars said nothing. Everything is written in the chat window's own font, white
-- with a thin outline as the game writes its own meter's lines, at the chat's size but never larger than 15. Each
-- line is a bar in the class's own colour, a little darker and seen through a little, under a shade that is
-- strongest at its bottom and gone at its top (which gives the bar some depth), with a gap before the next; it is
-- as long as the amount is against the largest.
local _, ns = ...
local K = ns.Kit

local M = {}
ns.Meter = M

local DM = C_DamageMeter
local UI = ns.UI
local GAP, PAD = 2, 7 -- between two lines; a line is as tall as its text and this
local SMALLEST, LARGEST = 12, 15 -- the text is the chat's size between these: a smaller chat's, never a larger one's
local HEAD_LARGEST = 14 -- the top line's text stops here
local GOLD, WHITE, QUIET, WARM = { 1, 0.82, 0 }, { 1, 1, 1 }, { 0.72, 0.72, 0.72 }, { 1, 0.5, 0.35 }
-- A class colour as a bar: the class's own colour this bright, seen through this much, and the shade over the line
-- this strong at its bottom.
local LIT, SEEN, SHADE = 0.62, 0.92, 0.4
local EVERY = 0.5 -- seconds between two readings while the meter shows

local frame, tab
local rows = {}
local offset = 0
local fontFile, fontSize = nil, 14
local rowHeight = 14 + PAD
local headSize, head = 14, 14 + 12 -- the top line's text and its height
local dimmed -- the chat window whose lines are unseen while the meter is up
local armedAt -- when Reset was first clicked: a second click within three seconds resets
local picked -- a fight the game has kept, by the game's number for it: nil while this fight or all of them is shown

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
	-- The line's number: gold on your own line, grey on the others.
	row.rank:SetText(index .. ".")
	local own = plain(s.isLocalPlayer) and s.isLocalPlayer == true
	local n = own and GOLD or QUIET
	row.rank:SetTextColor(n[1], n[2], n[3])
	if not pcall(row.name.SetText, row.name, s.name) then
		row.name:SetText("")
	end
	local class = plain(s.classFilename) and s.classFilename or nil
	local c = class and RAID_CLASS_COLORS and RAID_CLASS_COLORS[class]
	if c then
		row.bar:SetStatusBarColor(c.r * LIT, c.g * LIT, c.b * LIT, SEEN)
	else
		row.bar:SetStatusBarColor(0.34, 0.34, 0.34, SEEN)
	end
	if not pcall(fill, row.bar, max, s.totalAmount) then
		row.bar:SetMinMaxValues(0, 1)
		row.bar:SetValue(0)
	end
	if not (rate and pcall(both, row.value, s.totalAmount, s.amountPerSecond)) and not pcall(one, row.value, s.totalAmount) then
		row.value:SetText("")
	end
end

local function chatHost()
	local dock = GENERAL_CHAT_DOCK
	return (dock and dock.primary) or ChatFrame1
end

-- The chat window's font and the size picked for it (the game keeps both on the window): what the meter is written
-- in. The size is kept between a smallest and a largest that still make a list.
local function chatFont()
	local host = chatHost()
	local file, size
	if host and host.GetFont then
		local ok, f, h = pcall(host.GetFont, host)
		if ok and plain(f) and type(f) == "string" and f ~= "" and plain(h) and type(h) == "number" then
			file, size = f, h
		end
	end
	size = math.floor((size or 14) + 0.5)
	return file, math.max(SMALLEST, math.min(LARGEST, size))
end

-- White, in the chat's font, with a thin outline: read over any bar. Without the chat's font, the game's own outlined
-- numbers', which its own meter is written in.
local function write(fs, size)
	if not (fontFile and pcall(fs.SetFont, fs, fontFile, size or fontSize, "OUTLINE")) then
		local object = _G.NumberFontNormal or _G.GameFontHighlight
		if object then
			fs:SetFontObject(object)
		end
	end
	fs:SetTextColor(1, 1, 1)
	fs:SetShadowColor(0, 0, 0, 1)
	fs:SetShadowOffset(1, -1)
end

-- A line's three texts, in white (the number takes its colour as it is drawn).
local function dress(row)
	write(row.rank)
	write(row.name)
	write(row.value)
end

-- A line's place and pieces, set to the text's size: the number's column holds two figures and a dot.
local function placeRow(row, slot)
	local y = -head - (slot - 1) * (rowHeight + GAP)
	row:ClearAllPoints()
	row:SetHeight(rowHeight)
	row:SetPoint("TOPLEFT", 2, y)
	row:SetPoint("TOPRIGHT", -2, y)
	row.rank:SetWidth(math.floor(fontSize * 1.5 + 0.5))
end

-- A line: a bar over a darker track as wide as the line (the largest amount's bar fills it), a shade over both, and
-- on them the line's number, the name and the amount.
local function newRow(slot)
	local row = CreateFrame("Frame", nil, frame)
	local bar = CreateFrame("StatusBar", nil, row)
	bar:SetAllPoints()
	bar:SetStatusBarTexture("Interface\\Buttons\\WHITE8X8")
	bar:SetMinMaxValues(0, 1)
	bar:SetValue(0)
	local back = bar:CreateTexture(nil, "BACKGROUND")
	back:SetAllPoints()
	back:SetColorTexture(0, 0, 0, 0.4)
	-- The bar's own fill a layer down, as the game keeps its own bars': what is drawn over it is over it for sure.
	local fillTexture = bar:GetStatusBarTexture()
	if fillTexture and fillTexture.SetDrawLayer then
		fillTexture:SetDrawLayer("BORDER")
	end
	-- The shade: black over the whole line, strongest at the bottom and gone at the top (the track under it is dark
	-- already, so it shows on the bar). It is unseen until the game takes the gradient: a client that cannot draw one
	-- keeps flat bars.
	local shade = bar:CreateTexture(nil, "ARTWORK")
	shade:SetAllPoints()
	shade:SetTexture(UI.WHITE)
	shade:SetVertexColor(0, 0, 0, 0)
	if CreateColor then
		shade:SetGradient("VERTICAL", CreateColor(0, 0, 0, SHADE), CreateColor(0, 0, 0, 0))
	end
	row.bar, row.shade = bar, shade
	row.rank = K.Text(bar, "NumberFontNormal", "RIGHT", "OVERLAY")
	row.rank:SetPoint("LEFT", 3, 0)
	row.value = K.Text(bar, "NumberFontNormal", "RIGHT", "OVERLAY")
	row.value:SetPoint("RIGHT", -5, 0)
	row.name = K.Text(bar, "NumberFontNormal", "LEFT", "OVERLAY")
	row.name:SetPoint("LEFT", row.rank, "RIGHT", 4, 0)
	row.name:SetPoint("RIGHT", row.value, "LEFT", -8, 0)
	dress(row)
	placeRow(row, slot)
	rows[slot] = row
	return row
end

-- The text's size taken from the chat again (it may have been changed since): the top line, the lines and the note
-- follow.
local function measure()
	local file, size = chatFont()
	if file == fontFile and size == fontSize then
		return
	end
	fontFile, fontSize, rowHeight = file, size, size + PAD
	headSize = math.min(size, HEAD_LARGEST)
	head = headSize + 12
	if frame then
		for _, piece in ipairs(frame.pieces) do
			piece:SetHeight(head - 6)
			write(piece.label, headSize)
			piece:Tint()
			piece:Say(piece.label:GetText())
		end
		write(frame.note)
		frame.note:SetTextColor(0.85, 0.85, 0.85)
	end
	for slot, row in ipairs(rows) do
		dress(row)
		placeRow(row, slot)
	end
end

local function note(text)
	frame.note:SetText(text or "")
	frame.note:SetShown(text ~= nil and text ~= "")
end

-- The game's own names for this fight and for all of them.
local function fights(overall)
	if overall then
		return _G.DAMAGE_METER_OVERALL_SESSION or "Overall"
	end
	return _G.DAMAGE_METER_CURRENT_SESSION or "Current"
end

-- How long a fight lasted: 0:42, 12:05.
local function clock(seconds)
	seconds = math.floor(seconds + 0.5)
	return string.format("%d:%02d", math.floor(seconds / 60), seconds % 60)
end

-- The fights the game has kept since its meter was last reset, newest first: { id, name, label }. The name is the
-- game's (the enemy fought); a fight it gave no name is "Fight" and its number. The label adds how long it lasted.
local function kept()
	local out = {}
	if not (DM and DM.GetAvailableCombatSessions and DM.GetCombatSessionFromID) then
		return out
	end
	local ok, list = pcall(DM.GetAvailableCombatSessions)
	if not ok or type(list) ~= "table" then
		return out
	end
	for _, s in ipairs(list) do
		local id = type(s) == "table" and s.sessionID
		if plain(id) and type(id) == "number" then
			local name = s.name
			if not (plain(name) and type(name) == "string" and name ~= "") then
				local numbered = type(_G.DAMAGE_METER_COMBAT_NUMBER) == "string" and select(2, pcall(string.format, _G.DAMAGE_METER_COMBAT_NUMBER, id))
				name = type(numbered) == "string" and numbered ~= "" and numbered or ("Fight " .. id)
			end
			local seconds = s.durationSeconds
			local long = plain(seconds) and type(seconds) == "number" and seconds >= 1
			out[#out + 1] = { id = id, name = name, label = long and (name .. "  " .. clock(seconds)) or name }
		end
	end
	table.sort(out, function(a, b)
		return a.id > b.id
	end)
	return out
end

-- What "which fights" says: the kept fight's name, this fight or all of them. A kept fight the game no longer has
-- gives way to this fight.
local function showing()
	if picked then
		for _, fight in ipairs(kept()) do
			if fight.id == picked then
				return fight.name
			end
		end
		picked = nil
	end
	return fights(state().overall and true or false)
end

-- A text cut to its first bytes, never inside a letter of several bytes.
local function cut(text, bytes)
	while bytes > 0 do
		local after = text:byte(bytes + 1)
		if not after or after < 128 or after >= 192 then
			break
		end
		bytes = bytes - 1
	end
	return text:sub(1, bytes)
end

local function drawHead()
	local v = view()
	frame.what:Say(v and v.label or "")
	-- Reset, quiet until it is clicked once: then it asks, in a warmer colour.
	frame.reset.colour = armedAt and WARM or QUIET
	frame.reset:Say(armedAt and "Reset?" or "Reset")
	frame.reset:Tint()
	-- Which fights: a kept fight's name is cut to the room left between the other two pieces.
	local text = showing()
	frame.when:Say(text)
	local room = (frame:GetWidth() or 0) - (frame.what:GetWidth() or 0) - (frame.reset:GetWidth() or 0) - 28
	local bytes = #text
	while bytes > 4 and (frame.when:GetWidth() or 0) > room do
		bytes = #cut(text, bytes - 1)
		frame.when:Say(cut(text, bytes) .. "...")
	end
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
		local got, data
		if picked then
			got, data = pcall(DM.GetCombatSessionFromID, picked, v.type)
		else
			got, data = pcall(DM.GetCombatSessionFromType, state().overall and S.Overall or S.Current, v.type)
		end
		session = got and type(data) == "table" and data or nil
		sources = session and type(session.combatSources) == "table" and session.combatSources or nil
	end
	local n = sources and #sources or 0
	if n == 0 then
		for _, row in ipairs(rows) do
			row:Hide()
		end
		note(not ok and why or (picked and "Nothing of that in this fight." or state().overall and "Nothing yet." or "No fight yet."))
		return
	end
	note(nil)
	local room = math.max(1, math.floor(((frame:GetHeight() or 0) - head - 2) / (rowHeight + GAP)))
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
	picked = nil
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

-- What the choices are, for the dropdown buttons and for the tab's menu. after: run when one is picked.
local function countedRadios(root, after)
	local _, list = view()
	for _, entry in ipairs(list) do
		root:CreateRadio(entry.label, function(key)
			local v = view()
			return v ~= nil and v.key == key
		end, function(key)
			state().view = key
			offset = 0
			after()
		end, entry.key)
	end
end
-- Which fights: false this fight, true all of them, a number the kept fight of that number.
local function isShown(want)
	if type(want) == "number" then
		return picked == want
	end
	return picked == nil and (state().overall and true or false) == want
end
local function show(want)
	if type(want) == "number" then
		picked = want
	else
		picked = nil
		state().overall = want or nil
	end
	offset = 0
end
local function fightRadios(root, after)
	local function set(want)
		show(want)
		after()
	end
	root:CreateRadio(fights(false), isShown, set, false)
	root:CreateRadio(fights(true), isShown, set, true)
	-- then every fight the game has kept since the last reset, newest first
	local list = kept()
	if #list > 0 then
		if root.CreateDivider then
			root:CreateDivider()
		end
		for _, fight in ipairs(list) do
			root:CreateRadio(fight.label, isShown, set, fight.id)
		end
		-- a long list scrolls in the game's menu rather than run off the screen
		if #list > 16 and root.SetScrollMode then
			pcall(root.SetScrollMode, root, 400)
		end
	end
end

-- A piece of the top line: its text written like the lines', in its colour, white under the mouse; no art.
--   fill(root): the piece is one of the game's dropdown buttons, bare of the game's art: a small chevron after its
--     text, and a press opens the game's own menu, filled by fill, under it. nil when this client has no such button.
--   onClick(button): a plain button instead.
local function piece(parent, colour, tipTitle, tipBody, onClick, fill)
	local b
	if fill then
		local ok, d = pcall(CreateFrame, "DropdownButton", nil, parent)
		if not (ok and type(d) == "table" and type(d.SetupMenu) == "function") then
			return nil
		end
		if not pcall(d.SetupMenu, d, function(_, root)
			fill(root)
		end) then
			d:Hide()
			return nil
		end
		b = d
		b.chevron = UI.Mark(b, "Chevron", 10, colour, "OVERLAY")
	else
		b = CreateFrame("Button", nil, parent)
		b:RegisterForClicks("LeftButtonUp", "RightButtonUp")
		b:SetScript("OnClick", function(_, button)
			K.Sound("IG_MAINMENU_OPTION_CHECKBOX_ON")
			onClick(button)
			refresh()
		end)
	end
	b.colour = colour
	b.label = K.Text(b, "NumberFontNormal", "LEFT", "OVERLAY")
	b.label:SetPoint("LEFT", 4, 0)
	if b.chevron then
		-- The mark's own art keeps a margin round the chevron: it stands a few units after the text.
		b.chevron:SetPoint("LEFT", b.label, "RIGHT", 3, -1)
	end
	--- Writes the piece's text, and makes the piece as wide as it.
	function b:Say(text)
		self.label:SetText(text or "")
		self:SetWidth((self.label:GetStringWidth() or 30) + (self.chevron and 21 or 8))
	end
	--- Its colour: white under the mouse.
	function b:Tint()
		local c = self.over and WHITE or self.colour
		self.label:SetTextColor(c[1], c[2], c[3])
		if self.chevron then
			self.chevron:SetVertexColor(c[1], c[2], c[3])
		end
	end
	b:SetScript("OnEnter", function(self)
		self.over = true
		self:Tint()
		if tipTitle then
			GameTooltip:SetOwner(self, "ANCHOR_TOPLEFT")
			GameTooltip:SetText(tipTitle, 1, 1, 1)
			GameTooltip:AddLine(tipBody, 1, 0.82, 0, true)
			GameTooltip:Show()
		end
	end)
	b:SetScript("OnLeave", function(self)
		self.over = nil
		self:Tint()
		GameTooltip:Hide()
	end)
	b:SetHeight(head - 6)
	write(b.label, headSize)
	b:Tint()
	return b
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
	back:SetColorTexture(0, 0, 0, 0.5)
	-- What is counted and which fights: the game's dropdown buttons where the client has them, else words that a
	-- click moves to the next choice.
	local what = piece(frame, GOLD, nil, nil, nil, function(root)
		countedRadios(root, refresh)
	end)
	local when = what and piece(frame, GOLD, nil, nil, nil, function(root)
		fightRadios(root, refresh)
	end)
	if what and when then
		frame.dropdowns = true
	else
		if what then
			what:Hide()
		end
		what = piece(frame, GOLD, "What is counted", "Click for the next: damage done, healing done, damage taken, interrupts, dispels. Right-click for the one before.", function(button)
			local v, list = view()
			for i, entry in ipairs(list) do
				if entry == v then
					local step = button == "RightButton" and -1 or 1
					state().view = list[(i - 1 + step) % #list + 1].key
				end
			end
			offset = 0
		end)
		when = piece(frame, GOLD, "Which fights", "Click for the next: this fight, all of them, then each fight the game has kept since the last reset, newest first. Right-click for the one before.", function(button)
			local order = { false, true }
			for _, fight in ipairs(kept()) do
				order[#order + 1] = fight.id
			end
			local at = 1
			for i, want in ipairs(order) do
				if isShown(want) then
					at = i
				end
			end
			show(order[(at - 1 + (button == "RightButton" and -1 or 1)) % #order + 1])
		end)
	end
	what:SetPoint("TOPLEFT", 3, -3)
	when:SetPoint("LEFT", what, "RIGHT", 10, 0)
	-- Reset takes two clicks, three seconds apart at most.
	local again = piece(frame, QUIET, "Reset", "Empties the game's damage meter: every fight it kept. Click twice.", function()
		if armedAt and GetTime() - armedAt <= 3 then
			reset()
		else
			armedAt = GetTime()
		end
	end)
	again:SetPoint("TOPRIGHT", -3, -3)
	frame.what, frame.when, frame.reset = what, when, again
	frame.pieces = { what, when, again }
	frame.note = K.Text(frame, "NumberFontNormal", "CENTER")
	frame.note:SetPoint("LEFT", 12, -8)
	frame.note:SetPoint("RIGHT", -12, -8)
	frame.note:SetWordWrap(true)
	write(frame.note)
	frame.note:SetTextColor(0.85, 0.85, 0.85)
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
	measure()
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
		countedRadios(root, show)
		root:CreateDivider()
		fightRadios(root, show)
		root:CreateDivider()
		-- Two steps, as Reset in the top line takes two clicks.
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
	picked = nil -- the fights the game kept are gone
	if M.Shown() then
		refresh()
	end
end)
