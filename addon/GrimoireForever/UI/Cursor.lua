local _, ns = ...

-- A ring around the mouse cursor, so it is easy to find. It is thin and quiet, and always the same: there whenever
-- the cursor is, in a fight and out of one, the same size and the same weight. It goes only while the game hides the
-- cursor itself (a mouse button held on the world to turn or to look around) and is back with it. A plain click does
-- not make it blink. Nothing is clicked through it, and it changes nothing of the game's.
--
-- The switch is in Options ("Ring around the mouse cursor"); /grim cursor turns it as well. Off in Light mode.

local MEDIA = "Interface\\AddOns\\GrimoireForever\\Media\\"
local SIZE = 52 -- the ring's width, in interface units
local LIGHT = 0.85 -- how solid the ring is
-- Seconds a mouse button stays down on the world before the ring goes. The game hides the cursor as the button goes
-- down, for a click as for a turn of the camera; a click is over sooner than this, and the ring does not blink for it.
local GRACE = 0.12

local C = {}
ns.Cursor = C

local driver, frame
local held = 0 -- seconds the game has been hiding the cursor
local down = false -- a mouse button was down on the frame before
local onWorld = false -- that press began on the world, not on a window
local lastX, lastY

local function on()
	return ns.db ~= nil and ns.db.cursorRing == true
end

--- What the mouse is over: nil for the world.
local function over()
	local focus
	if GetMouseFoci then
		local foci = GetMouseFoci()
		focus = type(foci) == "table" and foci[1] or nil
	elseif GetMouseFocus then
		focus = GetMouseFocus()
	end
	if focus == WorldFrame then
		return nil
	end
	return focus
end

--- Whether the game is hiding the cursor: a mouse button held on the world turns the camera or the character. A press
--- that began on a window (a drag, a slider) hides nothing, wherever the mouse goes after.
local function hidden()
	local pressed = IsMouseButtonDown ~= nil and (IsMouseButtonDown("LeftButton") or IsMouseButtonDown("RightButton")) or false
	if pressed and not down then
		onWorld = over() == nil
	end
	down = pressed
	if IsMouselooking and IsMouselooking() then
		return true
	end
	return pressed and onWorld
end

local function build()
	frame = CreateFrame("Frame", "GrimoireForeverCursor", UIParent)
	frame:SetFrameStrata("TOOLTIP")
	frame:SetFrameLevel(100)
	frame:SetSize(SIZE, SIZE)
	frame:SetAlpha(LIGHT)
	frame:EnableMouse(false)
	frame:Hide()
	-- a soft dark ring under a thin light one: it reads on snow as on stone
	frame.shade = frame:CreateTexture(nil, "BACKGROUND")
	frame.shade:SetTexture(MEDIA .. "CursorShade.tga")
	frame.shade:SetAllPoints()
	frame.shade:SetVertexColor(0, 0, 0, 0.8)
	frame.ring = frame:CreateTexture(nil, "ARTWORK")
	frame.ring:SetTexture(MEDIA .. "Cursor.tga")
	frame.ring:SetAllPoints()
	frame.ring:SetVertexColor(1, 0.97, 0.9, 1)
end

local function rest()
	if frame then
		frame:Hide()
	end
	held, down, onWorld, lastX, lastY = 0, false, false, nil, nil
end

--- One frame of the game: the ring goes where the cursor is, or away with it.
local function tick(_, elapsed)
	if not on() then
		driver:Hide()
		rest()
		return
	end
	if hidden() then
		held = held + (type(elapsed) == "number" and elapsed > 0 and elapsed or 0)
		if held >= GRACE then
			if frame and frame:IsShown() then
				frame:Hide()
			end
			return
		end
	else
		held = 0
	end
	local scale = UIParent:GetEffectiveScale()
	local x, y = GetCursorPosition()
	if not (x and y and scale and scale > 0) then
		return
	end
	x, y = x / scale, y / scale
	if not frame then
		build()
	end
	if x ~= lastX or y ~= lastY then
		lastX, lastY = x, y
		frame:ClearAllPoints()
		frame:SetPoint("CENTER", UIParent, "BOTTOMLEFT", x, y)
	end
	if not frame:IsShown() then
		frame:Show()
	end
end

--- Starts or stops the ring, after the setting changed.
function C.Update()
	if not driver then
		driver = CreateFrame("Frame")
		driver:SetScript("OnUpdate", tick)
	end
	if on() then
		driver:Show()
	else
		driver:Hide()
		rest()
	end
end
ns.UpdateCursor = C.Update

--- For /grim cursor: turns the ring on or off and says which.
function C.Toggle()
	ns.db.cursorRing = not on()
	C.Update()
	if ns.RefreshOptions then
		ns.RefreshOptions()
	end
	ns.Print(on() and "cursor ring on." or "cursor ring off.")
end

ns.Listen("LOGIN", C.Update)
