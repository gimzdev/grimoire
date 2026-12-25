-- The Database page beyond items: every quest with a known start, every talent and every trainer ability of the nine
-- classes. UI/Items.lua owns the page and its first two lists (Upgrades, Items); this file adds the other three, each
-- a search box, a filter and a list. A list is built, and its data read, when it is first opened.
local _, ns = ...
local UI = ns.UI

local D = {}
ns.Database = D

local GREY, QUIET = { 0.64, 0.62, 0.58 }, { 0.47, 0.45, 0.42 }

local view = {
	quests = { text = "", mine = true, open = false, sort = "level" },
	talents = { text = "" },
	abilities = { text = "" },
	class = nil, -- nil: your own class; "all": every class
}
D.view = view

local function words(text)
	local out = {}
	for w in (text or ""):lower():gmatch("%S+") do
		out[#out + 1] = w
	end
	return out
end

local function has(lower, list)
	for _, w in ipairs(list) do
		if not lower:find(w, 1, true) then
			return false
		end
	end
	return true
end

local function count(n, one, many)
	return n .. " " .. (n == 1 and one or many)
end

--- 12500 as "12,500".
local function number(n)
	local s = tostring(math.floor(n + 0.5))
	local out = s:reverse():gsub("(%d%d%d)", "%1,"):reverse()
	return (out:gsub("^,", ""))
end

-- The class the talents and the abilities are listed for ---------------------------------------------------------

local function classOf()
	if view.class == "all" then
		return nil
	end
	return view.class or (ns.player and ns.player.class)
end

local function classLabel()
	local c = classOf() and ns.classes and ns.classes[classOf()]
	return "Class: " .. (c and c.name or "all")
end

local function classMenu(button, frame)
	local entries = { { "All classes", "all" } }
	for _, slug in ipairs(ns.classOrder or {}) do
		local c = ns.classes and ns.classes[slug]
		entries[#entries + 1] = { c and c.name or slug, slug }
	end
	UI.Menu(button, entries, function(value)
		view.class = value
		frame:Update()
	end, 2, classOf() or "all")
end

local CLASS_BUTTON = { menu = true, label = classLabel, click = classMenu }

-- Quests ----------------------------------------------------------------------------------------------------------
-- Data/Guide.lua, G.starts: { name, level, required level, side, giver (an object as minus its id), the giver's area,
-- x, y, starting item, previous quest, class mask, experience }.

local quests

local function questIndex()
	if quests then
		return quests
	end
	quests = {}
	local G = ns.guide
	for id, q in pairs(G and G.starts or {}) do
		local who = ns.Guide.EntityName(q[5])
		local zone = q[6] ~= 0 and ns.Guide.ZoneName(q[6]) or ""
		if zone == "" then
			zone = nil
		end
		quests[#quests + 1] = { id = id, q = q, who = who, zone = zone, lower = (q[1] .. " " .. (who or "") .. " " .. (zone or "")):lower() }
	end
	return quests
end

local function classBit()
	for i, slug in ipairs(ns.classOrder or {}) do
		if ns.player and slug == ns.player.class then
			return 2 ^ (i - 1)
		end
	end
end

--- A quest of your side and of your class.
local function yours(q, side, bit)
	return (q[4] == 3 or q[4] == side) and (q[11] == 0 or (bit ~= nil and math.floor(q[11] / bit) % 2 == 1))
end

--- A quest you can take now: your level is enough, it is neither done nor in your log, and the one before it is done.
local function takeable(id, q, level)
	local Guide = ns.Guide
	return q[3] <= level and not Guide.Completed(id) and not Guide.OnQuest(id) and (q[10] == 0 or Guide.Completed(q[10]))
end

local function questResults()
	local v = view.quests
	local list = words(v.text)
	local side = ns.player.faction == "horde" and 2 or 1
	local bit = classBit()
	local level = ns.player.level or 1
	local out = {}
	for _, row in ipairs(questIndex()) do
		local q = row.q
		local keep = not (v.mine or v.open) or yours(q, side, bit)
		if keep and v.open and not takeable(row.id, q, level) then
			keep = false
		end
		if keep and has(row.lower, list) then
			out[#out + 1] = row
		end
	end
	local byLevel = v.sort == "level"
	table.sort(out, function(a, b)
		local x, y = a.q, b.q
		if byLevel and x[2] ~= y[2] then
			return x[2] < y[2]
		end
		if x[1] ~= y[1] then
			return x[1] < y[1]
		end
		return a.id < b.id
	end)
	return out
end

-- The level below which a quest gives you no experience, as the game counts it.
local function greyLevel(p)
	return p <= 5 and 0 or p <= 39 and p - math.floor(p / 10) - 5 or p - math.floor(p / 5) - 1
end

--- A quest level's colour against yours, the quest log's own scale: red, orange, yellow, green, grey.
local function levelColor(level)
	local mine = ns.player and ns.player.level or 1
	if level <= 0 then
		return 1, 0.82, 0
	end
	local d = level - mine
	if d >= 5 then
		return 1, 0.3, 0.25
	elseif d >= 3 then
		return 1, 0.55, 0.25
	elseif d >= -2 then
		return 1, 0.82, 0
	elseif level > greyLevel(mine) then
		return 0.4, 0.78, 0.4
	end
	return 0.55, 0.55, 0.55
end

local function questPlace(q)
	return q[5] ~= 0 and q[6] ~= 0
end

local function questTip(owner, r)
	local q = r.q
	local lines = {}
	lines[#lines + 1] = { (q[2] > 0 and ("Level " .. q[2]) or "At your level") .. (q[3] > 1 and (", requires level " .. q[3]) or ""), GREY[1], GREY[2], GREY[3] }
	if r.who or r.zone then
		local at = questPlace(q) and string.format(" (%d, %d)", math.floor(q[7] + 0.5), math.floor(q[8] + 0.5)) or ""
		lines[#lines + 1] = { "Starts: " .. (r.who or "") .. (r.who and r.zone and ", " or "") .. (r.zone or "") .. at, 1, 1, 1 }
	end
	if q[9] ~= 0 then
		local it = (ns.items and ns.items[q[9]]) or (ns.minor and ns.minor[q[9]])
		lines[#lines + 1] = { it and ("Starts from an item: " .. it[1]) or "Starts from an item.", 1, 1, 1 }
	end
	if q[10] ~= 0 then
		lines[#lines + 1] = { "After: " .. ns.Guide.QuestName(q[10]) .. (ns.Guide.Completed(q[10]) and " (done)" or ""), 1, 1, 1 }
	end
	local only = q[11] ~= 0 and ns.ClassList(q[11])
	if only then
		lines[#lines + 1] = { "Only for: " .. only, 1, 1, 1 }
	end
	if q[4] ~= 3 then
		lines[#lines + 1] = { q[4] == 2 and "Horde" or "Alliance", GREY[1], GREY[2], GREY[3] }
	end
	if q[12] > 0 then
		lines[#lines + 1] = { number(q[12]) .. " experience", GREY[1], GREY[2], GREY[3] }
	end
	if ns.Guide.Completed(r.id) then
		lines[#lines + 1] = { "You have done it.", 0.6, 0.89, 0.48 }
	elseif ns.Guide.OnQuest(r.id) then
		lines[#lines + 1] = { "It is in your quest log.", 1, 1, 1 }
	end
	if questPlace(q) then
		lines[#lines + 1] = { "Click for the way there", QUIET[1], QUIET[2], QUIET[3] }
	end
	UI.TextTooltip(owner, q[1], lines)
end

local function questGo(r)
	local q = r.q
	if not questPlace(q) then
		ns.Print("Grimoire has no place for the start of " .. q[1] .. ".")
		return
	end
	ns.Guide.GoTo({ area = q[6], x = q[7], y = q[8], title = r.who or q[1], sub = q[1] })
end

local function textRow(list)
	local row = UI.Row(list)
	row.name = UI.Text(row, 12.5, ns.RGB.white, { weight = "medium" })
	row.name:SetPoint("TOPLEFT", 52, -7)
	row.name:SetPoint("TOPRIGHT", -12, -7)
	row.sub = UI.Text(row, 11, ns.RGB.mist)
	row.sub:SetPoint("TOPLEFT", 52, -26)
	row.sub:SetPoint("TOPRIGHT", -12, -26)
	row:HookScript("OnLeave", function()
		GameTooltip:Hide()
	end)
	return row
end

local function questRow(list)
	local row = textRow(list)
	row.level = UI.Text(row, 13, ns.RGB.white, { weight = "bold", justify = "CENTER" })
	row.level:SetPoint("LEFT", 6, 0)
	row.level:SetWidth(40)
	row:HookScript("OnEnter", function(self)
		if self.item then
			questTip(self, self.item)
		end
	end)
	row:SetScript("OnClick", function(self)
		if self.item then
			questGo(self.item)
		end
	end)
	return row
end

local function questFill(row, r)
	row.item = r
	local q = r.q
	row.level:SetText(q[2] > 0 and tostring(q[2]) or "-")
	row.level:SetTextColor(levelColor(q[2]))
	local state = ns.Guide.Completed(r.id) and "  done" or ns.Guide.OnQuest(r.id) and "  in your log" or nil
	row.name:SetText(q[1] .. (state and ns.Hex(ns.HEX.fog, state) or ""))
	local bits = {}
	if r.who or r.zone then
		bits[#bits + 1] = (r.who or "") .. (r.who and r.zone and ", " or "") .. (r.zone or "")
	elseif q[9] ~= 0 then
		bits[#bits + 1] = "starts from an item"
	end
	if q[3] > 1 then
		bits[#bits + 1] = "requires " .. q[3]
	end
	local only = q[11] ~= 0 and ns.ClassList(q[11], 4)
	if only then
		bits[#bits + 1] = only
	end
	if q[4] ~= 3 and not (view.quests.mine or view.quests.open) then
		bits[#bits + 1] = q[4] == 2 and "Horde" or "Alliance"
	end
	if q[12] > 0 then
		bits[#bits + 1] = ns.Hex(ns.HEX.fog, number(q[12]) .. " XP")
	end
	row.sub:SetText(table.concat(bits, "  ·  "))
end

-- Talents ---------------------------------------------------------------------------------------------------------

local talents

local function talentIndex()
	if talents then
		return talents
	end
	talents = {}
	for ci, slug in ipairs(ns.classOrder or {}) do
		local c = ns.talents and ns.talents[slug]
		for ti, tree in ipairs(c and c.trees or {}) do
			for n, t in ipairs(tree.talents or {}) do
				local text = t.desc and t.desc[#t.desc] or ""
				talents[#talents + 1] = {
					cls = slug,
					tree = tree.name,
					t = t,
					order = ((ci * 10 + ti) * 100 + (t.row or 0)) * 1000 + (t.col or 0) * 100 + n,
					title = t.name:lower(),
					lower = (t.name .. " " .. tree.name .. " " .. text):lower(),
				}
			end
		end
	end
	table.sort(talents, function(a, b)
		return a.order < b.order
	end)
	return talents
end

--- The rows of the class chosen that have every word, in the index's order; those with the words in their name come
--- before those with them in their text.
local function byClass(index, text)
	local list = words(text)
	local cls = classOf()
	local out, rest = {}, {}
	for _, row in ipairs(index) do
		if (not cls or row.cls == cls) and has(row.lower, list) then
			if #list == 0 or not row.title or has(row.title, list) then
				out[#out + 1] = row
			else
				rest[#rest + 1] = row
			end
		end
	end
	for _, row in ipairs(rest) do
		out[#out + 1] = row
	end
	return out
end

local function talentTip(owner, r)
	local t = r.t
	local c = ns.classes and ns.classes[r.cls]
	local lines = { { (c and c.name or r.cls) .. ", " .. r.tree .. ", row " .. ((t.row or 0) + 1), GREY[1], GREY[2], GREY[3] } }
	local first, last = t.desc and t.desc[1], t.desc and t.desc[#t.desc]
	if first and last and last ~= first then
		lines[#lines + 1] = { "Rank 1: " .. first, 1, 0.82, 0 }
		lines[#lines + 1] = { "Rank " .. #t.desc .. ": " .. last, 1, 0.82, 0 }
	elseif first then
		lines[#lines + 1] = { first, 1, 0.82, 0 }
	end
	if t.status == "new" then
		lines[#lines + 1] = { "New in Forever", 0.6, 0.89, 0.48 }
	elseif t.status == "changed" then
		lines[#lines + 1] = { "Changed from Classic", 0.95, 0.77, 0.42 }
	end
	UI.TextTooltip(owner, t.name, lines)
end

local function iconRow(tip)
	return function(list)
		local row = textRow(list)
		row.icon = UI.Icon(row, 32)
		row.icon:SetPoint("LEFT", 10, 0)
		row:HookScript("OnEnter", function(self)
			if self.item then
				tip(self, self.item)
			end
		end)
		return row
	end
end

local function talentFill(row, r)
	row.item = r
	local t = r.t
	row.icon:SetIcon(ns.Icon(t.icon))
	local badge = t.status == "new" and "  new in Forever" or t.status == "changed" and "  changed from Classic" or nil
	row.name:SetText(t.name .. (badge and ns.Hex(ns.HEX.fog, badge) or ""))
	local max = t.max or (t.desc and #t.desc) or 1
	row.sub:SetText(table.concat({ ns.ClassText(r.cls), r.tree, "row " .. ((t.row or 0) + 1), count(max, "rank", "ranks") }, "  ·  "))
end

-- Abilities: one row for an ability, with the level of each of its ranks ---------------------------------------------

local abilities

local function abilityIndex()
	if abilities then
		return abilities
	end
	abilities = {}
	for _, slug in ipairs(ns.classOrder or {}) do
		local seen = {}
		for _, a in ipairs(ns.abilities and ns.abilities[slug] or {}) do
			local row = seen[a.name]
			if not row then
				row = { cls = slug, name = a.name, icon = a.icon, ranks = {}, lower = a.name:lower() }
				seen[a.name] = row
				abilities[#abilities + 1] = row
			end
			row.ranks[#row.ranks + 1] = a
		end
	end
	return abilities
end

local function abilityTip(owner, r)
	local a = r.ranks[#r.ranks]
	local lines = {}
	if a.rank and a.rank ~= "" then
		lines[#lines + 1] = a.rank
	end
	lines[#lines + 1] = "Learned at level " .. a.level
	UI.SpellTooltip(owner, a.id, a.name, lines)
end

local function abilityFill(row, r)
	row.item = r
	row.icon:SetIcon(ns.Icon(r.icon))
	row.name:SetText(r.name)
	local levels = {}
	for _, a in ipairs(r.ranks) do
		levels[#levels + 1] = a.level
	end
	local when = #levels == 1 and ("level " .. levels[1]) or (#levels .. " ranks, at levels " .. table.concat(levels, ", "))
	row.sub:SetText(ns.ClassText(r.cls) .. "  ·  " .. when)
end

-- A list: search box, buttons, chips, count, rows ---------------------------------------------------------------------

local SPECS = {
	quests = {
		view = view.quests,
		placeholder = "Search quests: a name, a giver, a zone...",
		buttons = {
			{
				tip = "Click to sort another way.",
				label = function()
					return view.quests.sort == "level" and "Sort: level" or "Sort: name"
				end,
				click = function(_, frame)
					view.quests.sort = view.quests.sort == "level" and "name" or "level"
					frame:Update()
				end,
			},
		},
		chips = { { "mine", "My side and class" }, { "open", "I can take now" } },
		hint = "Click a quest for the way to it",
		row = questRow,
		fill = questFill,
		results = questResults,
		count = function(n)
			return count(n, "quest", "quests")
		end,
		key = function()
			local v = view.quests
			return table.concat({ v.text, tostring(v.mine), tostring(v.open), v.sort }, "|")
		end,
	},
	talents = {
		view = view.talents,
		placeholder = "Search talents: a name, a tree, a word of its text...",
		buttons = { CLASS_BUTTON },
		row = iconRow(talentTip),
		fill = talentFill,
		results = function()
			return byClass(talentIndex(), view.talents.text)
		end,
		count = function(n)
			return count(n, "talent", "talents")
		end,
		key = function()
			return view.talents.text .. "|" .. tostring(classOf())
		end,
	},
	abilities = {
		view = view.abilities,
		placeholder = "Search abilities: Fireball, Sunder Armor...",
		buttons = { CLASS_BUTTON },
		row = iconRow(abilityTip),
		fill = abilityFill,
		results = function()
			return byClass(abilityIndex(), view.abilities.text)
		end,
		count = function(n)
			return count(n, "ability", "abilities")
		end,
		key = function()
			return view.abilities.text .. "|" .. tostring(classOf())
		end,
	},
}

local function buildList(frame, top, spec)
	local m = { parts = {}, chips = {}, buttons = {} }
	local function part(x)
		m.parts[#m.parts + 1] = x
		return x
	end
	m.search = part(UI.Search(frame, 300, spec.placeholder, function(text)
		spec.view.text = text
		frame:Update()
	end))
	m.search:SetPoint("TOPLEFT", 0, -top)
	local anchor = m.search
	for _, b in ipairs(spec.buttons or {}) do
		local button = part(UI.Button(frame, b.label(), 130, 28))
		if b.menu then
			button:AddChevron()
		end
		button.tip = b.tip
		button:SetPoint("LEFT", anchor, "RIGHT", anchor == m.search and 10 or 8, 0)
		button:SetScript("OnClick", function(self)
			b.click(self, frame)
		end)
		button.spec = b
		m.buttons[#m.buttons + 1] = button
		anchor = button
	end
	for _, c in ipairs(spec.chips or {}) do
		local chip = part(UI.Chip(frame, c[2], function()
			spec.view[c[1]] = not spec.view[c[1]]
			frame:Update()
		end))
		chip.key = c[1]
		m.chips[#m.chips + 1] = chip
	end
	local y = top + 40
	if #m.chips > 0 then
		local width = frame:GetWidth() > 0 and frame:GetWidth() or 730
		y = y + UI.Flow(m.chips, frame, 0, y, width, 6) + 14
	end
	m.count = part(UI.Text(frame, 12, ns.RGB.mist, { weight = "medium" }))
	m.count:SetPoint("TOPLEFT", 2, -y)
	if spec.hint then
		local hint = part(UI.Text(frame, 11, ns.RGB.fog, { justify = "RIGHT" }))
		hint:SetPoint("TOPRIGHT", -4, -(y + 1))
		hint:SetText(spec.hint)
	end
	local card
	card, m.list = UI.CardList(frame, 46, spec.row, spec.fill)
	part(card)
	card:SetPoint("TOPLEFT", 0, -(y + 26))
	card:SetPoint("BOTTOMRIGHT")

	function m:SetShown(on)
		for _, x in ipairs(self.parts) do
			x:SetShown(on)
		end
	end

	function m:Update()
		for _, chip in ipairs(self.chips) do
			chip:SetSelected(spec.view[chip.key] and true or false)
		end
		for _, button in ipairs(self.buttons) do
			button:SetLabel(button.spec.label())
			button:FitWidth(110)
		end
		local results = spec.results()
		self.count:SetText(spec.count(#results))
		-- The same search keeps its place when the page refreshes; a new one starts at the top.
		local key = spec.key()
		self.list:SetData(results, self.shownKey == key)
		self.shownKey = key
	end
	return m
end

--- One of the lists this file adds to the page ("quests", "talents", "abilities"), built when it is first opened;
--- nil for a list that is not this file's.
function D.List(frame, top, key)
	local spec = SPECS[key]
	return spec and buildList(frame, top, spec) or nil
end

local LEDES = {
	quests = "Every quest with a known start. Click one for the way to it.",
	talents = "Every talent of the nine classes, as Forever has them.",
	abilities = "Every ability a trainer teaches, with the level of each rank.",
}

function D.Lede(mode)
	return LEDES[mode]
end
