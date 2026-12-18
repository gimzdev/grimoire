-- The card for Tarnished Undermine Reals (Real.lua): up while a dead boss still holds yours, gone once it is in your
-- bags. The cross puts it away until the next boss dies.
local _, ns = ...
local UI = ns.UI
local R = ns.Real

local card

local function tooltip(self)
	local lines = {}
	local waiting = R.Pending()
	for _, row in ipairs(waiting) do
		lines[#lines + 1] = { row.name .. (row.place and row.place ~= "" and ns.Hex(ns.HEX.fog, "  " .. row.place) or ""), 1, 1, 1 }
	end
	local first = waiting[1]
	if first and first.dungeon then
		local looted, all = R.Count(first.dungeon)
		lines[#lines + 1] = " "
		lines[#lines + 1] = { first.dungeon.name .. ": " .. looted .. " of " .. all .. " bosses looted today.", 0.64, 0.62, 0.58 }
	end
	lines[#lines + 1] = { "A boss gives you its Reals once a day. /grim real lists the day.", 0.47, 0.45, 0.42 }
	UI.TextTooltip(self, "Tarnished Undermine Real", lines, "ANCHOR_BOTTOM")
end

local function build()
	local f = CreateFrame("Frame", "GrimoireForeverReal", UIParent)
	f:SetSize(300, 46)
	f:SetPoint("TOP", UIParent, "TOP", 0, -138)
	f:SetFrameStrata("HIGH")
	f:EnableMouse(true)
	UI.Surface(f, 12, { 0.08, 0.085, 0.1, 0.94 }, { 1, 1, 1, 0.1 })
	f.icon = UI.Icon(f, 28)
	f.icon:SetPoint("LEFT", 10, 0)
	f.name = UI.Text(f, 13, ns.RGB.white, { weight = "bold" })
	f.name:SetPoint("TOPLEFT", 48, -8)
	f.name:SetPoint("RIGHT", -34, 0)
	f.name:SetText("Tarnished Undermine Real")
	f.sub = UI.Text(f, 11, ns.RGB.mist)
	f.sub:SetPoint("TOPLEFT", 48, -25)
	f.sub:SetPoint("RIGHT", -34, 0)
	f.close = CreateFrame("Button", nil, f)
	f.close:SetSize(22, 22)
	f.close:SetPoint("RIGHT", -8, 0)
	f.close.x = UI.Mark(f.close, "Close", 11, ns.RGB.fog)
	f.close.x:SetPoint("CENTER")
	f.close:SetScript("OnEnter", function(self)
		self.x:SetVertexColor(unpack(ns.RGB.white))
	end)
	f.close:SetScript("OnLeave", function(self)
		self.x:SetVertexColor(unpack(ns.RGB.fog))
	end)
	f.close:SetScript("OnClick", function()
		R.Dismiss()
	end)
	f:SetScript("OnEnter", tooltip)
	f:SetScript("OnLeave", function()
		GameTooltip:Hide()
	end)
	f:Hide()
	return f
end

--- Shows the card while a boss waits, with the first one's name and how many more.
function ns.UpdateRealCard()
	local waiting = (ns.db and ns.db.realReminder ~= false and not R.hidden) and R.Pending() or {}
	if #waiting == 0 then
		if card then
			card:Hide()
		end
		return
	end
	card = card or build()
	card.icon:SetIcon(ns.ItemIcon(R.ITEM, "inv_misc_coin_16"), 2)
	card.sub:SetText("Loot " .. waiting[1].name .. (#waiting > 1 and (" and " .. (#waiting - 1) .. " more") or ""))
	card:Show()
end

ns.Listen("REAL", function()
	ns.UpdateRealCard()
	-- the Dungeons page marks the bosses looted today
	if ns.RefreshDungeonReals then
		ns.RefreshDungeonReals()
	end
end)
