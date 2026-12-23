-- A strict fake of the game's interface for the add-on's tests: frames with real anchors and sizes, the templates the
-- add-on builds on (as the client's own XML defines them), secret values that refuse what the game refuses, clicks that
-- only land on what is really on top, and a dump of everything visible for the layout drawing (draw.py).
-- A widget answers only to the methods the client documents (widget-api.lua): anything else is nil, as in game.
local API = {}
for kind, names in pairs(WIDGET_API) do
	local set = {}
	for n in names:gmatch("%S+") do set[n] = true end
	API[kind] = set
end

SCREEN_W, SCREEN_H = 1920, 1080
NOW = 1000
MISSING = {} -- documented methods the fake does not act out, as "Kind:Method"
UNKNOWN_ATLAS = {}
local unpack = table.unpack or unpack
_G.unpack = unpack
local function noop() end

-- Secret values: what the game hands add-ons in a fight. Add-on code may store them and pass them to the calls that
-- take them; arithmetic, comparison, joining and indexing fail, as in game.
local hidden = setmetatable({}, { __mode = "k" })
local SecretMT = {}
local function refuse(what)
	return function() error("add-on code " .. what .. " a secret value", 2) end
end
for _, k in ipairs({ "__add", "__sub", "__mul", "__div", "__mod", "__unm", "__idiv", "__pow" }) do SecretMT[k] = refuse("did arithmetic on") end
SecretMT.__concat, SecretMT.__lt, SecretMT.__le, SecretMT.__eq = refuse("joined text to"), refuse("compared"), refuse("compared"), refuse("compared")
SecretMT.__index, SecretMT.__newindex, SecretMT.__call, SecretMT.__len = refuse("indexed"), refuse("wrote into"), refuse("called"), refuse("measured")
SecretMT.__tostring = refuse("turned into text")
function SECRET(v) local s = setmetatable({}, SecretMT) hidden[s] = { v } return s end
function issecretvalue(v) return type(v) == "table" and hidden[v] ~= nil end
local function reveal(v) if issecretvalue(v) then return hidden[v][1], true end return v, false end
REVEAL = reveal
-- A call that does not take secrets from add-on code.
local function plainOnly(what, ...)
	for i = 1, select("#", ...) do
		if issecretvalue((select(i, ...))) then error(what .. " does not take a secret value from add-on code", 3) end
	end
end

-- Text ---------------------------------------------------------------------------------------------------------------
FONTS = {}
local function font(name, size, r, g, b) FONTS[name] = { name = name, size = size, r = r or 1, g = g or 0.82, b = b or 0 } _G[name] = FONTS[name] end
font("GameFontNormal", 12) font("GameFontNormalSmall", 10) font("GameFontNormalLarge", 16) font("GameFontNormalOutline", 12)
font("GameFontNormalMed3", 14) font("GameFontNormalHuge", 20)
font("GameFontHighlight", 12, 1, 1, 1) font("GameFontHighlightSmall", 10, 1, 1, 1) font("GameFontHighlightLarge", 16, 1, 1, 1)
font("GameFontHighlightOutline", 12, 1, 1, 1) font("GameFontHighlightMedium", 14, 1, 1, 1)
font("GameFontDisable", 12, 0.5, 0.5, 0.5) font("GameFontDisableSmall", 10, 0.5, 0.5, 0.5)
font("GameFontRed", 12, 1, 0.1, 0.1) font("GameFontGreen", 12, 0.1, 1, 0.1) font("GameFontRedSmall", 10, 1, 0.1, 0.1) font("GameFontGreenSmall", 10, 0.1, 1, 0.1)
font("PriceFont", 14) font("PriceFontWhite", 14, 1, 1, 1) font("PriceFontGray", 14, 0.5, 0.5, 0.5) font("PriceFontRed", 14, 1, 0.1, 0.1) font("PriceFontGreen", 14, 0.1, 1, 0.1)
font("NumberFont_Normal_Med", 14, 1, 1, 1) font("NumberFontNormal", 14, 1, 1, 1) font("NumberFontNormalSmall", 12, 1, 1, 1)
font("Number14FontWhite", 14, 1, 1, 1) font("ChatFontNormal", 14, 1, 1, 1) font("SystemFont_Shadow_Large2", 18, 1, 1, 1) font("SystemFont_Shadow_Med1", 12, 1, 1, 1)
-- As the client's Fonts.xml: the outlined numbers and the chat's text are Arial Narrow at 14.
FONTS.NumberFontNormal.file, FONTS.NumberFontNormal.flags = "Fonts\\ARIALN.TTF", "OUTLINE"
FONTS.ChatFontNormal.file, FONTS.ChatFontNormal.flags = "Fonts\\ARIALN.TTF", ""

-- What a text shows, without its colour codes; an icon escape counts as one square.
local function visible(text)
	text = tostring(text or "")
	text = text:gsub("|c%x%x%x%x%x%x%x%x", ""):gsub("|r", "")
	text = text:gsub("|T.-|t", "\1"):gsub("|A.-|a", "\1")
	text = text:gsub("|H.-|h(.-)|h", "%1"):gsub("|n", "\n"):gsub("||", "|")
	return text
end
VISIBLE = visible
local NARROW, WIDE = "iljI.,:;'!|()[]ft ", "mwMW@%"
local function widthOf(text, size)
	local w = 0
	for i = 1, #text do
		local c = text:sub(i, i)
		if c == "\1" then w = w + 1.05
		elseif NARROW:find(c, 1, true) then w = w + 0.3
		elseif WIDE:find(c, 1, true) then w = w + 0.85
		elseif c:match("%u") then w = w + 0.68
		elseif c:match("%d") then w = w + 0.56
		elseif c:byte() >= 128 then w = w + 0.28 -- one byte of a longer letter
		else w = w + 0.52 end
	end
	return w * size
end

-- Widgets ----------------------------------------------------------------------------------------------------------
local Widget, Parent = {}, {}
local function class(kind, parent) Widget[kind] = {} Parent[kind] = parent return Widget[kind] end
local Region = class("Region")
local Layered = class("Layered", "Region") -- what a frame draws: its layer and its tint
local FontString, Texture = class("FontString", "Layered"), class("Texture", "Layered")
class("MaskTexture", "Texture")
local Frame = class("Frame", "Region")
local Button = class("Button", "Frame")
local CheckButton = class("CheckButton", "Button")
local EditBox, StatusBar = class("EditBox", "Frame"), class("StatusBar", "Frame")
local ScrollFrame, Slider = class("ScrollFrame", "Frame"), class("Slider", "Frame")
class("GameTooltip", "Frame")
class("DropdownButton", "Button") -- the game's intrinsic: a Button and the game's own Lua (DROPDOWN below)
API.DropdownButton = API.Button
local MT = {}
local function find(kind, k)
	while kind do
		local v = Widget[kind][k]
		if v ~= nil then return v end
		kind = Parent[kind]
	end
end
local function meta(kind)
	if not MT[kind] then
		local api = API[kind] or API.Frame
		MT[kind] = { __index = function(_, k)
			local v = find(kind, k)
			if v ~= nil then return v end
			if api[k] then MISSING[kind .. ":" .. k] = true return noop end
			return nil
		end }
	end
	return MT[kind]
end
ALL = {}
local serial = 0
local function new(kind, parent, name)
	if not Widget[kind] then error("the fake game has no widget of kind " .. tostring(kind), 3) end
	serial = serial + 1
	local o = setmetatable({ _kind = kind, _parent = parent, _shown = true, _points = {}, _alpha = 1, _scripts = {}, _name = name, _n = serial, _children = {}, _regions = {} }, meta(kind))
	ALL[#ALL + 1] = o
	if name then _G[name] = o end
	return o
end
local function isFrame(o) local k = o._kind while k do if k == "Frame" then return true end k = Parent[k] end return false end
local function run(o, script, ...) local fn = o._scripts[script] if fn then return fn(o, ...) end end
RUN = run

-- Geometry: origin at the bottom left of the screen, y up, as the game counts.
local H = { LEFT = 0, RIGHT = 1, CENTER = 0.5, TOP = 0.5, BOTTOM = 0.5, TOPLEFT = 0, BOTTOMLEFT = 0, TOPRIGHT = 1, BOTTOMRIGHT = 1 }
local V = { TOP = 1, BOTTOM = 0, CENTER = 0.5, LEFT = 0.5, RIGHT = 0.5, TOPLEFT = 1, TOPRIGHT = 1, BOTTOMLEFT = 0, BOTTOMRIGHT = 0 }
local rect
local function natural(o)
	-- A size the widget has by itself: a text's own size, an atlas's.
	if o._kind == "FontString" then
		local size = o._size or 12
		local text = visible((reveal(o._text)))
		local w = widthOf(text, size)
		local lines = 1
		for _ in text:gmatch("\n") do lines = lines + 1 end
		return w, lines * size + (lines - 1) * (o._spacing or 0)
	elseif o._kind == "Texture" or o._kind == "MaskTexture" then
		return o._nw, o._nh
	end
end
function rect(o)
	if o._fixed then return unpack(o._fixed) end
	if o._busy then error("anchors run in a circle at " .. tostring(o._name or o._kind), 2) end
	o._busy = true
	local l, r, t, b, cx, cy
	for _, p in ipairs(o._points) do
		local rel = p[2]
		if rel == "parent" then rel = o._parent end
		local rl, rb, rw, rh = 0, 0, SCREEN_W, SCREEN_H
		if rel then rl, rb, rw, rh = rect(rel) end
		if rl and rw and rb and rh then
			local px, py = rl + H[p[3]] * rw + p[4], rb + V[p[3]] * rh + p[5]
			if H[p[1]] == 0 then l = px elseif H[p[1]] == 1 then r = px else cx = px end
			if V[p[1]] == 1 then t = py elseif V[p[1]] == 0 then b = py else cy = py end
		end
	end
	local w, h = o._w, o._h
	if l and r then w = r - l end
	if t and b then h = t - b end
	local nw, nh = natural(o)
	if o._kind == "FontString" and w and w > 0 and o._wrap ~= false and nw and nw > w then
		-- Wrapped: as many lines as the width asks for.
		local lines = math.ceil(nw / w)
		if o._maxLines and o._maxLines > 0 then lines = math.min(lines, o._maxLines) end
		nh = lines * (o._size or 12) + (lines - 1) * (o._spacing or 0)
	end
	if not w or w <= 0 then w = nw end
	if not h or h <= 0 then h = nh end
	o._busy = nil
	w, h = w or 0, h or 0
	if o._scrollOf then
		-- A scroll frame's child sits at its top left, moved up by the scroll.
		local sl, sb, sw, sh = rect(o._scrollOf)
		if not sl then return nil end
		if w <= 0 then w = sw end
		return sl, sb + sh + (o._scrollOf._scroll or 0) - h, w, h
	end
	local left = l or (r and r - w) or (cx and cx - w / 2)
	local bottom = b or (t and t - h) or (cy and cy - h / 2)
	if not (left and bottom) then return nil end
	return left, bottom, w, h
end
RECT = rect

local POINTS = H
function Region:SetPoint(point, a, b, c, d)
	if not POINTS[point] then error("SetPoint: no such point " .. tostring(point), 2) end
	local rel, relPoint, x, y = "parent", point, 0, 0
	if type(a) == "number" then
		x, y = a, b or 0
	elseif a ~= nil then
		rel = a
		if type(rel) == "string" then rel = _G[rel] or error("SetPoint: no frame named " .. a, 2) end
		if type(b) == "string" then relPoint, x, y = b, c or 0, d or 0 elseif type(b) == "number" then x, y = b, c or 0 end
	elseif b ~= nil then
		rel = nil -- the screen
		if type(b) == "string" then relPoint, x, y = b, c or 0, d or 0 end
	end
	if not POINTS[relPoint] then error("SetPoint: no such point " .. tostring(relPoint), 2) end
	if type(rel) == "table" and rel ~= "parent" and not rel._kind then error("SetPoint: not a region", 2) end
	plainOnly("SetPoint", x, y)
	for i, p in ipairs(self._points) do if p[1] == point then table.remove(self._points, i) break end end
	self._points[#self._points + 1] = { point, rel, relPoint, x, y }
end
function Region:ClearAllPoints() self._points = {} end
function Region:SetAllPoints(rel)
	if rel == nil or rel == true then rel = "parent" end
	self._points = { { "TOPLEFT", rel, "TOPLEFT", 0, 0 }, { "BOTTOMRIGHT", rel, "BOTTOMRIGHT", 0, 0 } }
end
function Region:GetNumPoints() return #self._points end
function Region:GetPoint(i)
	local p = self._points[i or 1]
	if not p then return nil end
	return p[1], p[2] == "parent" and self._parent or p[2], p[3], p[4], p[5]
end
function Region:SetSize(w, h) plainOnly("SetSize", w, h) self._w, self._h = w, h end
function Region:SetWidth(w) plainOnly("SetWidth", w) self._w = w end
function Region:SetHeight(h) plainOnly("SetHeight", h) self._h = h end
function Region:GetWidth() local _, _, w = rect(self) return w or self._w or 0 end
function Region:GetHeight() local _, _, _, h = rect(self) return h or self._h or 0 end
function Region:GetSize() return self:GetWidth(), self:GetHeight() end
function Region:GetLeft() return (rect(self)) end
function Region:GetBottom() local _, b = rect(self) return b end
function Region:GetRight() local l, _, w = rect(self) return l and l + w end
function Region:GetTop() local _, b, _, h = rect(self) return b and b + h end
function Region:GetCenter() local l, b, w, h = rect(self) if l then return l + w / 2, b + h / 2 end end
function Region:GetRect() return rect(self) end
function Region:IsRectValid() return (rect(self)) ~= nil end
function Region:GetObjectType() return self._kind end
function Region:IsObjectType(kind) local k = self._kind while k do if k == kind then return true end k = Parent[k] end return false end
function Region:GetName() return self._name end
function Region:GetDebugName() return self._name or self._kind end
function Region:GetParent() return self._parent end
function Region:IsForbidden() return false end
function Region:SetScale(s) self._scale = s end
function Region:GetScale() return self._scale or 1 end
function Region:GetEffectiveScale() return 1 end
function Region:SetAlpha(a) self._alpha = a end
function Region:GetAlpha() return self._alpha end
function Region:SetAlphaFromBoolean(on, a, b) self._alpha = reveal(on) and (a or 1) or (b or 0) end
function Region:SetIgnoreParentAlpha(on) self._ownAlpha = on end
local function effAlpha(o)
	local a, p = reveal(o._alpha) or 1, o._parent
	if o._ownAlpha then return a end
	return a * (p and effAlpha(p) or 1)
end
function Region:Show() self:SetShown(true) end
function Region:Hide() self:SetShown(false) end
function Region:IsShown() return self._shown end
function Region:IsVisible()
	local o = self
	while o do
		if not o._shown then return false end
		o = o._parent
	end
	return true
end
local function spread(o, vis)
	run(o, vis and "OnShow" or "OnHide")
	for _, c in ipairs(o._children) do if c._shown then spread(c, vis) end end
end
function Region:SetShown(on)
	on = on and true or false
	local was = self:IsVisible()
	self._shown = on
	if isFrame(self) and was ~= self:IsVisible() then spread(self, on) end
end
function Region:SetParent(p)
	local old = self._parent
	if old then
		for _, list in ipairs({ old._children, old._regions }) do
			for i, c in ipairs(list) do if c == self then table.remove(list, i) break end end
		end
	end
	self._parent = p
	if p then local list = isFrame(self) and p._children or p._regions list[#list + 1] = self end
end
function Region:SetScript(k, fn)
	if fn ~= nil and type(fn) ~= "function" then error("SetScript: not a function", 2) end
	self._scripts[k] = fn
end
function Region:GetScript(k) return self._scripts[k] end
function Region:HasScript() return true end
function Region:HookScript(k, fn) local old = self._scripts[k] self._scripts[k] = function(...) if old then old(...) end fn(...) end end
function Region:EnableMouse(on) self._mouse = on and true or false end
function Region:IsMouseEnabled() return self._mouse or false end
function Region:IsMouseOver() return HOVER == self end
function Layered:SetDrawLayer(layer, sub) self._layer, self._sub = layer, sub or 0 end
function Layered:GetDrawLayer() return self._layer, self._sub or 0 end
function Layered:SetVertexColor(r, g, b, a) self._color, self._gradient = { reveal(r), reveal(g), reveal(b), reveal(a) or 1 }, nil end
function Layered:GetVertexColor() local c = self._color or { 1, 1, 1, 1 } return c[1], c[2], c[3], c[4] end

-- FontString
function FontString:SetText(t) self._text = t end
function FontString:GetText() return self._text end
function FontString:SetFormattedText(fmt, ...)
	local args, secret = { ... }, false
	for i = 1, select("#", ...) do local v, s = reveal(args[i]) args[i] = v secret = secret or s end
	local text = string.format(fmt, unpack(args, 1, select("#", ...)))
	self._text = secret and SECRET(text) or text
end
function FontString:SetFont(file, size, flags)
	plainOnly("SetFont", file, size, flags)
	if type(file) ~= "string" or type(size) ~= "number" or size <= 0 then error("SetFont: a font file and a size", 2) end
	self._size, self._file, self._flags, self._font = size, file, flags or "", nil
	return true
end
function FontString:GetFont() return self._file or "Fonts\\FRIZQT__.TTF", self._size or 12, self._flags or "" end
function FontString:SetFontObject(f)
	if type(f) == "string" then f = FONTS[f] or error("no font named " .. f, 2) end
	if type(f) ~= "table" or not f.size then error("SetFontObject: not a font", 2) end
	self._size, self._font = f.size, f.name
	self._file, self._flags = f.file, f.flags
	self._tc = { f.r, f.g, f.b, 1 }
end
function FontString:GetFontObject() return self._font and FONTS[self._font] end
function FontString:SetTextColor(r, g, b, a) self._tc = { reveal(r), reveal(g), reveal(b), reveal(a) or 1 } end
function FontString:GetTextColor() local c = self._tc or { 1, 1, 1, 1 } return c[1], c[2], c[3], c[4] end
function FontString:SetJustifyH(j) if not ({ LEFT = 1, RIGHT = 1, CENTER = 1 })[j] then error("SetJustifyH: " .. tostring(j), 2) end self._jh = j end
function FontString:SetJustifyV(j) if not ({ TOP = 1, BOTTOM = 1, MIDDLE = 1 })[j] then error("SetJustifyV: " .. tostring(j), 2) end self._jv = j end
function FontString:GetJustifyH() return self._jh or "CENTER" end
function FontString:SetWordWrap(on) self._wrap = on and true or false end
function FontString:CanWordWrap() return self._wrap ~= false end
function FontString:SetNonSpaceWrap() end
function FontString:SetMaxLines(n) self._maxLines = n end
function FontString:SetSpacing(s) self._spacing = s end
function FontString:GetSpacing() return self._spacing or 0 end
function FontString:GetUnboundedStringWidth() return (natural(self)) end
function FontString:GetStringWidth()
	local nw = natural(self)
	local _, _, w = rect(self)
	if self._w and self._w > 0 and w then return math.min(nw, w) end
	return nw
end
FontString.GetWrappedWidth = FontString.GetStringWidth
function FontString:GetStringHeight() local _, _, _, h = rect(self) return h or select(2, natural(self)) end
function FontString:GetLineHeight() return self._size or 12 end
function FontString:GetNumLines() return math.max(1, math.floor(self:GetStringHeight() / (self._size or 12) + 0.5)) end
function FontString:IsTruncated()
	local nw = natural(self)
	local _, _, w = rect(self)
	return w ~= nil and self._wrap == false and nw > w + 0.5
end
function FontString:SetShadowOffset() end
function FontString:SetShadowColor() end
function FontString:SetTextToFit(t) self._text = t self._w = nil end

-- Texture. Sizes of the atlases the add-on places by their own size (width, height), as the client's art has them.
ATLAS = {
	["uiframe-tab-left"] = { 35, 36 }, ["uiframe-tab-right"] = { 37, 36 }, ["_uiframe-tab-center"] = { 16, 36 },
	["uiframe-activetab-left"] = { 35, 42 }, ["uiframe-activetab-right"] = { 37, 42 }, ["_uiframe-activetab-center"] = { 16, 42 },
	["auctionhouse-ui-inputfield-left"] = { 14, 33 }, ["auctionhouse-ui-inputfield-right"] = { 14, 33 }, ["auctionhouse-ui-inputfield-middle"] = { 16, 33 },
	["auctionhouse-itemheaderframe"] = { 342, 72 }, ["coin-gold"] = { 12, 14 }, ["coin-silver"] = { 12, 14 }, ["coin-copper"] = { 12, 14 },
	["auctionhouse-icon-checkmark"] = { 14, 13 }, ["auctionhouse-ui-sortarrow"] = { 9, 8 },
}
-- SetTexture takes a secret value from add-on code, as the client documents (an icon the game names in a fight).
function Texture:SetTexture(t) self._tex, self._atlas, self._fill = t, nil, nil return true end
function Texture:GetTexture() return self._tex end
function Texture:SetAtlas(name, useSize)
	plainOnly("SetAtlas", name)
	self._atlas, self._tex, self._fill = name, nil, nil
	if name and not ATLAS[name] then UNKNOWN_ATLAS[name] = true end
	if useSize and name and ATLAS[name] then self._w, self._h = ATLAS[name][1], ATLAS[name][2] end
	if name and ATLAS[name] then self._nw, self._nh = ATLAS[name][1], ATLAS[name][2] end
	return true
end
function Texture:GetAtlas() return self._atlas end
function Texture:SetColorTexture(r, g, b, a) plainOnly("SetColorTexture", r, g, b, a) self._fill, self._tex, self._atlas = { r, g, b, a or 1 }, nil, nil end
function Texture:SetTexCoord(...) if select("#", ...) ~= 4 and select("#", ...) ~= 8 then error("SetTexCoord: 4 or 8 numbers", 2) end end
function Texture:SetBlendMode(m) if not ({ ADD = 1, BLEND = 1, DISABLE = 1, MOD = 1, ALPHAKEY = 1 })[m] then error("SetBlendMode: " .. tostring(m), 2) end self._blend = m end
function Texture:SetDesaturated(on) self._grey = on end
function Texture:SetHorizTile() end
function Texture:SetVertTile() end
function Texture:AddMaskTexture() end
function Texture:SetRotation() end
-- A gradient between two of the game's colour objects, in the place of the texture's one tint: "HORIZONTAL" runs from
-- the left (the first colour) to the right, "VERTICAL" from the bottom (the first colour) to the top.
function Texture:SetGradient(orientation, first, second)
	if orientation ~= "HORIZONTAL" and orientation ~= "VERTICAL" then error("SetGradient: orientation " .. tostring(orientation), 2) end
	local function rgba(c, which)
		if type(c) ~= "table" or type(c.GetRGBA) ~= "function" then error("SetGradient: the " .. which .. " colour is not one made by CreateColor", 3) end
		local r, g, b, a = c:GetRGBA()
		plainOnly("SetGradient", r, g, b, a)
		return { r, g, b, a }
	end
	self._gradient = { orientation, rgba(first, "first"), rgba(second, "second") }
	self._color = { unpack(self._gradient[2]) }
end
--- A texture's gradient: its orientation, its first colour and its second ({ r, g, b, a } each); nothing without one.
function GRADIENT(t) local g = t._gradient if g then return g[1], g[2], g[3] end end

-- Frame
local events = {}
function Frame:CreateTexture(name, layer, _, sub)
	if layer and not ({ BACKGROUND = 1, BORDER = 1, ARTWORK = 1, OVERLAY = 1, HIGHLIGHT = 1 })[layer] then error("CreateTexture: no layer " .. tostring(layer), 2) end
	local t = new("Texture", self, name)
	t._layer, t._sub = layer or "ARTWORK", sub or 0
	self._regions[#self._regions + 1] = t
	return t
end
function Frame:CreateMaskTexture(name, layer)
	local t = new("MaskTexture", self, name)
	t._layer = layer or "ARTWORK"
	self._regions[#self._regions + 1] = t
	return t
end
function Frame:CreateFontString(name, layer, inherits)
	if layer and not ({ BACKGROUND = 1, BORDER = 1, ARTWORK = 1, OVERLAY = 1, HIGHLIGHT = 1 })[layer] then error("CreateFontString: no layer " .. tostring(layer), 2) end
	local f = new("FontString", self, name)
	f._layer = layer or "ARTWORK"
	if inherits then f:SetFontObject(inherits) end
	self._regions[#self._regions + 1] = f
	return f
end
function Frame:GetEffectiveAlpha() return effAlpha(self) end
function Frame:GetChildren() return unpack(self._children) end
function Frame:GetRegions() return unpack(self._regions) end
function Frame:GetNumChildren() return #self._children end
function Frame:RegisterEvent(e)
	if KNOWN_EVENTS and not KNOWN_EVENTS[e] then error("RegisterEvent: the client has no event " .. tostring(e), 2) end
	events[e] = events[e] or {}
	self._events = self._events or {}
	if not self._events[e] then self._events[e] = true table.insert(events[e], self) end
	return true
end
function Frame:UnregisterEvent(e)
	if self._events then self._events[e] = nil end
	for i, f in ipairs(events[e] or {}) do if f == self then table.remove(events[e], i) break end end
end
function Frame:UnregisterAllEvents() for e in pairs(self._events or {}) do self:UnregisterEvent(e) end end
function Frame:IsEventRegistered(e) return self._events and self._events[e] or false end
function Frame:SetFrameLevel(n) plainOnly("SetFrameLevel", n) self._level = n end
function Frame:GetFrameLevel() return self._level or ((self._parent and isFrame(self._parent)) and self._parent:GetFrameLevel() + 1 or 1) end
local STRATA = { BACKGROUND = 1, LOW = 2, MEDIUM = 3, HIGH = 4, DIALOG = 5, FULLSCREEN = 6, FULLSCREEN_DIALOG = 7, TOOLTIP = 8 }
function Frame:SetFrameStrata(s) if not STRATA[s] then error("SetFrameStrata: " .. tostring(s), 2) end self._strata = s end
function Frame:GetFrameStrata() return self._strata or (self._parent and isFrame(self._parent) and self._parent:GetFrameStrata()) or "MEDIUM" end
function Frame:SetID(id) self._id = id end
function Frame:GetID() return self._id or 0 end
function Frame:EnableMouseWheel(on) self._wheel = on and true or false end
function Frame:IsMouseWheelEnabled() return self._wheel == true end
function Frame:SetClipsChildren(on) self._clips = on end
function Frame:DoesClipChildren() return self._clips or false end
local function descends(f, top)
	local p = f._parent
	while p do
		if p == top then return true end
		p = p._parent
	end
	return false
end
--- Over every other frame of its layer. What it holds goes up with it: a level set by hand keeps its distance to it.
function Frame:Raise()
	local strata, max = self:GetFrameStrata(), -1
	for _, f in ipairs(ALL) do
		if isFrame(f) and f ~= self and not descends(f, self) and f:GetFrameStrata() == strata then
			max = math.max(max, f:GetFrameLevel())
		end
	end
	local old = self:GetFrameLevel()
	if max < old then return end
	local delta = max + 1 - old
	for _, f in ipairs(ALL) do
		if isFrame(f) and f._level and descends(f, self) then f._level = f._level + delta end
	end
	self._level = old + delta
end
function Frame:Lower() end
--- A frame that is raised whenever it, or something it holds, is clicked (the game's chat windows and panels).
function Frame:SetToplevel(on) self._toplevel = on and true or false end
function Frame:IsToplevel() return self._toplevel or false end
function Frame:RegisterForDrag() end
function Frame:SetMovable() end
function Frame:SetClampedToScreen() end
function Frame:SetHitRectInsets() end
function Frame:SetAttribute(k, v) self._attr = self._attr or {} self._attr[k] = v end
function Frame:GetAttribute(k) return self._attr and self._attr[k] end
function Frame:SetMouseClickEnabled(on) self._mouse = on and true or false end
function Frame:SetPropagateMouseClicks() end
function Frame:SetPropagateMouseMotion() end
function Frame:IsProtected() return false end

-- Button
function Button:SetText(t)
	plainOnly("Button:SetText", t)
	self._label = t
	if not self._fs then
		-- The game gives a button its text the first time one is set.
		local fs = self:CreateFontString(nil, "ARTWORK", self._nf and self._nf.name or "GameFontNormal")
		fs:SetPoint("CENTER")
		self._fs = fs
	end
	self._fs._text = t
end
function Button:GetText() return self._label end
function Button:SetFormattedText(fmt, ...) self:SetText(string.format(fmt, ...)) end
function Button:GetFontString() return self._fs end
function Button:SetFontString(fs) self._fs = fs fs._text = self._label end
function Button:GetTextWidth() return self._fs and (natural(self._fs)) or 0 end
function Button:GetTextHeight() return self._fs and select(2, natural(self._fs)) or 0 end
function Button:Enable() self._off = nil end
function Button:Disable() self._off = true end
function Button:SetEnabled(on) self._off = not on or nil end
function Button:IsEnabled() return not self._off end
function Button:RegisterForClicks(...) self._clicks = { ... } end
function Button:SetMotionScriptsWhileDisabled() end
function Button:LockHighlight() self._locked = true end
function Button:UnlockHighlight() self._locked = nil end
function Button:SetButtonState(s) self._state = s end
function Button:GetButtonState() return self._state or "NORMAL" end
local function fontSetter(key) return function(self, f) if type(f) == "string" then f = FONTS[f] or error("no font named " .. f, 2) end self[key] = f if key == "_nf" and self._fs then self._fs:SetFontObject(f) end end end
Button.SetNormalFontObject, Button.SetHighlightFontObject, Button.SetDisabledFontObject = fontSetter("_nf"), fontSetter("_hf"), fontSetter("_df")
local function texSetter(key, layer)
	return function(self, t)
		local tex = self[key]
		if type(t) == "table" then self[key] = t return end
		if not tex then tex = self:CreateTexture(nil, layer) tex:SetAllPoints() self[key] = tex end
		tex:SetTexture(t)
	end, function(self) return self[key] end, function(self, a) local tex = self[key] if not tex then tex = self:CreateTexture(nil, layer) tex:SetAllPoints() self[key] = tex end tex:SetAtlas(a) end
end
Button.SetNormalTexture, Button.GetNormalTexture, Button.SetNormalAtlas = texSetter("_nt", "ARTWORK")
Button.SetPushedTexture, Button.GetPushedTexture, Button.SetPushedAtlas = texSetter("_pt", "HIGHLIGHT")
Button.SetHighlightTexture, Button.GetHighlightTexture, Button.SetHighlightAtlas = texSetter("_ht", "HIGHLIGHT")
Button.SetDisabledTexture, Button.GetDisabledTexture, Button.SetDisabledAtlas = texSetter("_dt", "HIGHLIGHT")
function Button:Click(button) CLICK(self, button) end
function CheckButton:SetChecked(on) self._checked = reveal(on) and true or false end
function CheckButton:GetChecked() return self._checked or false end
CheckButton.SetCheckedTexture, CheckButton.GetCheckedTexture = texSetter("_ct", "HIGHLIGHT")

-- EditBox
local function changed(self, user) run(self, "OnTextChanged", user and true or false) end
function EditBox:SetText(t)
	plainOnly("EditBox:SetText", t)
	t = tostring(t or "")
	if self._numeric then t = t:gsub("%D", "") end
	if self._max and self._max > 0 then t = t:sub(1, self._max) end
	local was = self._text or ""
	self._text = t
	if was ~= t then changed(self, false) end
end
function EditBox:GetText() return self._text or "" end
function EditBox:SetNumber(n) self:SetText(tostring(math.floor(n))) end
function EditBox:GetNumber() return tonumber(self._text or "") or 0 end
function EditBox:SetNumeric(on) self._numeric = on and true or false end
function EditBox:IsNumeric() return self._numeric or false end
function EditBox:SetMaxLetters(n) self._max = n end
function EditBox:GetMaxLetters() return self._max or 0 end
function EditBox:GetNumLetters() return #(self._text or "") end
function EditBox:SetAutoFocus(on) self._auto = on end
function EditBox:SetFocus() if FOCUS ~= self then if FOCUS then FOCUS:ClearFocus() end FOCUS = self run(self, "OnEditFocusGained") end end
function EditBox:ClearFocus() if FOCUS == self then FOCUS = nil run(self, "OnEditFocusLost") end end
function EditBox:HasFocus() return FOCUS == self end
function EditBox:HighlightText() end
function EditBox:ClearHighlightText() end
function EditBox:SetCursorPosition() end
function EditBox:SetTextInsets(l, r, t, b) self._insets = { l, r, t, b } end
function EditBox:SetMultiLine() end
function EditBox:Enable() self._off = nil end
function EditBox:Disable() self._off = true end
function EditBox:SetEnabled(on) self._off = not on or nil end
function EditBox:IsEnabled() return not self._off end
function EditBox:Insert(t) self:SetText((self._text or "") .. t) end
EditBox.SetFont, EditBox.GetFont, EditBox.SetFontObject, EditBox.GetFontObject = FontString.SetFont, FontString.GetFont, FontString.SetFontObject, FontString.GetFontObject
EditBox.SetTextColor, EditBox.GetTextColor, EditBox.SetJustifyH, EditBox.SetJustifyV = FontString.SetTextColor, FontString.GetTextColor, FontString.SetJustifyH, FontString.SetJustifyV
EditBox.SetShadowOffset, EditBox.SetShadowColor, EditBox.SetSpacing = noop, noop, noop

-- StatusBar: takes secret values, as the client's does.
function StatusBar:SetMinMaxValues(lo, hi) self._lo, self._hi = lo, hi end
function StatusBar:GetMinMaxValues() return self._lo or 0, self._hi or 1 end
function StatusBar:SetValue(v) self._value = v end
function StatusBar:GetValue() return self._value or 0 end
function StatusBar:SetStatusBarTexture(t)
	if type(t) == "table" then self._bar = t return end
	if not self._bar then self._bar = self:CreateTexture(nil, "ARTWORK") self._bar:SetAllPoints() end
	if type(t) == "string" and not t:find("[\\/]") then self._bar:SetAtlas(t) else self._bar:SetTexture(t) end
end
function StatusBar:GetStatusBarTexture() return self._bar end
function StatusBar:SetStatusBarColor(r, g, b, a) self._barColor = { reveal(r), reveal(g), reveal(b), reveal(a) or 1 } end
function StatusBar:GetStatusBarColor() local c = self._barColor or { 1, 1, 1, 1 } return c[1], c[2], c[3], c[4] end
function StatusBar:SetOrientation() end
function StatusBar:SetReverseFill() end
function StatusBar:SetFillStyle() end

-- ScrollFrame and Slider
function ScrollFrame:SetScrollChild(c) self._child = c c._scrollOf = self end
function ScrollFrame:GetScrollChild() return self._child end
function ScrollFrame:SetVerticalScroll(v) plainOnly("SetVerticalScroll", v) self._scroll = v end
function ScrollFrame:GetVerticalScroll() return self._scroll or 0 end
function ScrollFrame:GetVerticalScrollRange() return math.max(0, (self._child and self._child:GetHeight() or 0) - self:GetHeight()) end
function ScrollFrame:SetHorizontalScroll() end
function ScrollFrame:GetHorizontalScroll() return 0 end
function ScrollFrame:UpdateScrollChildRect() end
function Slider:SetMinMaxValues(lo, hi) self._lo, self._hi = lo, hi end
function Slider:GetMinMaxValues() return self._lo or 0, self._hi or 0 end
function Slider:SetValue(v) local was = self._value self._value = v if was ~= v then run(self, "OnValueChanged", v) end end
function Slider:GetValue() return self._value or 0 end
function Slider:SetValueStep() end
function Slider:SetOrientation() end
function Slider:SetThumbTexture(t) self._thumb = self._thumb or self:CreateTexture(nil, "OVERLAY") end
function Slider:GetThumbTexture() self._thumb = self._thumb or self:CreateTexture(nil, "OVERLAY") return self._thumb end
function Slider:SetObeyStepOnDrag() end
function Slider:Enable() self._off = nil end
function Slider:Disable() self._off = true end
function Slider:SetEnabled(on) self._off = not on or nil end
function Slider:IsEnabled() return not self._off end

-- Every method the fake acts out must be one the client has: otherwise the fake would pass a call the game refuses.
for kind, impl in pairs(Widget) do
	local api = API[kind] or API.Frame
	if kind == "Region" then api = setmetatable({}, { __index = function(_, k) return API.Texture[k] and API.FontString[k] and API.Frame[k] end }) end
	if kind == "Layered" then api = setmetatable({}, { __index = function(_, k) return API.Texture[k] and API.FontString[k] end }) end
	for name in pairs(impl) do
		if type(name) == "string" and name:match("^%u") and not api[name] then
			error("the fake game acts out " .. kind .. ":" .. name .. ", which this client does not document")
		end
	end
end

-- Templates: the ones the add-on builds on, as the client's XML defines them (sizes, keys, what their scripts do).
TEMPLATES = {}
local function tex(f, key, layer, atlas, w, h) local t = f:CreateTexture(nil, layer or "BACKGROUND") if atlas then t:SetAtlas(atlas, true) end if w then t:SetSize(w, h) end if key then f[key] = t end return t end
local function three(f, la, ma, ra)
	tex(f, "Left", "BACKGROUND", la) tex(f, "Right", "BACKGROUND", ra) tex(f, "Middle", "BACKGROUND", ma)
	f.Left:SetPoint("LEFT") f.Right:SetPoint("RIGHT")
	f.Middle:SetPoint("TOPLEFT", f.Left, "TOPRIGHT") f.Middle:SetPoint("BOTTOMRIGHT", f.Right, "BOTTOMLEFT")
end
local function buttonText(f, fontName, key)
	local fs = f:CreateFontString(nil, "ARTWORK", fontName)
	fs:SetPoint("CENTER")
	f:SetFontString(fs)
	f[key or "Text"] = fs
	return fs
end
function TEMPLATES.UIPanelButtonTemplate(f)
	f:SetSize(40, 22)
	three(f) f.Left:SetSize(12, 22) f.Right:SetSize(12, 22)
	for _, key in ipairs({ "Left", "Middle", "Right" }) do f[key]:SetTexture("Interface\\Buttons\\UI-Panel-Button-Up") end
	buttonText(f, "GameFontNormalOutline")
	f.fitTextCanWidthDecrease, f.fitTextWidthPadding = true, 40
	function f:FitToText() self:SetWidth(math.max(self.fitTextCanWidthDecrease and 0 or self:GetWidth(), self:GetTextWidth() + (self.fitTextWidthPadding or 0))) end
	function f:SetTextToFit(t) self:SetText(t) self:FitToText() end
	f:SetScript("OnEnter", function(self) if self.tooltipText then GameTooltip:SetOwner(self, "ANCHOR_RIGHT") GameTooltip:SetText(self.tooltipText) GameTooltip:Show() end end)
	f:SetScript("OnLeave", function() GameTooltip:Hide() end)
end
function TEMPLATES.PanelTabButtonTemplate(f)
	f:SetSize(10, 32)
	local p = f:GetParent()
	if p then p.Tabs = p.Tabs or {} p.Tabs[#p.Tabs + 1] = f end -- parentArray
	tex(f, "LeftActive", "BACKGROUND", "uiframe-activetab-left"):SetPoint("TOPLEFT", -1, 0)
	tex(f, "RightActive", "BACKGROUND", "uiframe-activetab-right"):SetPoint("TOPRIGHT", 8, 0)
	tex(f, "MiddleActive", "BACKGROUND", "_uiframe-activetab-center")
	f.MiddleActive:SetPoint("TOPLEFT", f.LeftActive, "TOPRIGHT") f.MiddleActive:SetPoint("TOPRIGHT", f.RightActive, "TOPLEFT")
	tex(f, "Left", "BACKGROUND", "uiframe-tab-left"):SetPoint("TOPLEFT", -3, 0)
	tex(f, "Right", "BACKGROUND", "uiframe-tab-right"):SetPoint("TOPRIGHT", 7, 0)
	tex(f, "Middle", "BACKGROUND", "_uiframe-tab-center")
	f.Middle:SetPoint("TOPLEFT", f.Left, "TOPRIGHT") f.Middle:SetPoint("TOPRIGHT", f.Right, "TOPLEFT")
	local fs = buttonText(f, "GameFontNormalSmall")
	fs:ClearAllPoints() fs:SetPoint("CENTER", 0, 2) fs:SetHeight(10)
	f:SetFrameLevel(f:GetFrameLevel() + 4)
	f:SetScript("OnShow", function(self) PanelTemplates_TabResize(self, self:GetParent().tabPadding, nil, self:GetParent().minTabWidth, self:GetParent().maxTabWidth) end)
	f:SetScript("OnEnter", function(self) GameTooltip:Hide() end)
	f:SetScript("OnLeave", function() GameTooltip:Hide() end)
end
function TEMPLATES.AuctionHouseFrameTabTemplate(f)
	TEMPLATES.PanelTabButtonTemplate(f)
	f:SetScript("OnShow", function(self) PanelTemplates_TabResize(self, 20, nil, 70) end)
end
-- The tab the game's auction window makes its own three from (and that other add-ons make theirs from): a click sets
-- its displayMode on the nearest frame above that has SetDisplayMode.
function TEMPLATES.AuctionHouseFrameDisplayModeTabTemplate(f)
	TEMPLATES.AuctionHouseFrameTabTemplate(f)
	f:SetScript("OnClick", function(self)
		local up = self:GetParent()
		while up and not up.SetDisplayMode do up = up:GetParent() end
		if up then up:SetDisplayMode(self.displayMode) end
		PlaySound(SOUNDKIT.IG_CHARACTER_INFO_TAB)
	end)
end
function TEMPLATES.InputBoxTemplate(f)
	three(f, "common-search-border-left", "common-search-border-middle", "common-search-border-right")
	f.Left:SetSize(8, 20) f.Right:SetSize(8, 20) f.Left:ClearAllPoints() f.Left:SetPoint("LEFT", -5, 0)
	f:SetFontObject("ChatFontNormal")
	f:SetScript("OnEscapePressed", function(self) self:ClearFocus() end)
end
function SearchBoxTemplate_OnTextChanged(self)
	local empty = self:GetText() == ""
	self.clearButton:SetShown(not empty)
	self.Instructions:SetShown(empty)
end
function TEMPLATES.SearchBoxTemplate(f)
	TEMPLATES.InputBoxTemplate(f)
	f:SetFontObject("GameFontHighlightSmall")
	local ins = f:CreateFontString(nil, "ARTWORK", "GameFontDisableSmall")
	ins:SetPoint("TOPLEFT", 16, 0) ins:SetPoint("BOTTOMRIGHT", -20, 0) ins:SetJustifyH("LEFT") ins:SetText(SEARCH)
	f.Instructions = ins
	tex(f, "searchIcon", "OVERLAY", "common-search-magnifyingglass", 10, 10):SetPoint("LEFT", 1, -1)
	local clear = CreateFrame("Button", nil, f)
	clear:SetSize(17, 17) clear:SetPoint("RIGHT", -3, 0) clear:Hide()
	clear:SetScript("OnClick", function(self) local box = self:GetParent() box:SetText("") box:ClearFocus() end)
	f.clearButton = clear
	f:SetAutoFocus(false) f:SetTextInsets(16, 20, 0, 0)
	f:SetScript("OnEnterPressed", function(self) self:ClearFocus() end)
	f:SetScript("OnTextChanged", SearchBoxTemplate_OnTextChanged)
end
function TEMPLATES.LargeInputBoxTemplate(f)
	f:SetSize(110, 33)
	three(f, "auctionhouse-ui-inputfield-left", "auctionhouse-ui-inputfield-middle", "auctionhouse-ui-inputfield-right")
	f:SetFontObject("NumberFont_Normal_Med") f:SetTextInsets(10, 10, 0, 5)
	f:SetScript("OnEscapePressed", function(self) self:ClearFocus() end)
end
function TEMPLATES.LargeMoneyInputFrameTemplate(f)
	local function box(key, atlas, letters)
		local e = CreateFrame("EditBox", nil, f, "LargeInputBoxTemplate")
		e:SetNumeric(true) e:SetAutoFocus(false) e:SetMaxLetters(letters) e:SetFontObject("PriceFont")
		tex(e, "Icon", "ARTWORK", atlas, 12, 14):SetPoint("RIGHT", -10, 2)
		function e:SetAmount(n) self:SetNumber(n) end
		function e:GetAmount() return self:GetNumber() or 0 end
		function e:Clear() self:SetText("") end
		e:SetScript("OnTextChanged", function(self) self:GetParent():OnAmountChanged() end)
		f[key] = e
		return e
	end
	local c, s, g = box("CopperBox", "coin-copper", 2), box("SilverBox", "coin-silver", 2), box("GoldBox", "coin-gold", 7)
	c:SetSize(50, 33) c:SetPoint("RIGHT")
	s:SetSize(50, 33) s:SetPoint("RIGHT", c, "LEFT", -6, 0)
	g:SetPoint("LEFT") g:SetPoint("RIGHT", s, "LEFT", -6, 0)
	function f:SetAmount(amount) self.CopperBox:SetAmount(amount % 100) self.SilverBox:SetAmount(math.floor((amount % 10000) / 100)) self.GoldBox:SetAmount(math.floor(amount / 10000)) end
	function f:GetAmount() return self.CopperBox:GetAmount() + self.SilverBox:GetAmount() * 100 + self.GoldBox:GetAmount() * 10000 end
	function f:Clear() self.CopperBox:Clear() self.SilverBox:Clear() self.GoldBox:Clear() end
	function f:SetEnabled(on) self.CopperBox:SetEnabled(on) self.SilverBox:SetEnabled(on) self.GoldBox:SetEnabled(on) end
	function f:SetOnValueChangedCallback(fn) self.onValueChangedCallback = fn end
	function f:OnAmountChanged() if self.onValueChangedCallback then self.onValueChangedCallback() end end
end
function TEMPLATES.NineSlicePanelTemplate(f) f:SetAllPoints() f:SetFrameLevel(500) end
function TEMPLATES.InsetFrameTemplate(f)
	f.layoutType = "InsetFrameTemplate"
	local bg = f:CreateTexture(nil, "BACKGROUND", nil, -5)
	bg:SetTexture("Interface\\FrameGeneral\\UI-Background-Marble") bg:SetAllPoints()
	f.Bg = bg
	f:SetFrameLevel(f:GetParent() and f:GetParent():GetFrameLevel() or 1) -- useParentLevel
	f.NineSlice = CreateFrame("Frame", nil, f, "NineSlicePanelTemplate")
	f.NineSlice:SetFrameLevel(f:GetFrameLevel())
end
function TEMPLATES.ColumnDisplayButtonShortTemplate(f)
	f:SetSize(10, 19)
	three(f) f.Left:SetSize(5, 19) f.Right:SetSize(4, 19) f.Left:ClearAllPoints() f.Left:SetPoint("TOPLEFT") f.Right:ClearAllPoints() f.Right:SetPoint("BOTTOMRIGHT")
	for _, key in ipairs({ "Left", "Middle", "Right" }) do f[key]:SetTexture("Interface\\FriendsFrame\\WhoFrame-ColumnTabs") end
	local fs = buttonText(f, "GameFontHighlightSmall")
	fs:ClearAllPoints() fs:SetPoint("LEFT", 8, 0)
end
function TEMPLATES.UIRadioButtonTemplate(f)
	f:SetSize(16, 16)
	local fs = f:CreateFontString(nil, "BACKGROUND", "GameFontNormalSmall")
	fs:SetPoint("LEFT", f, "RIGHT", 5, 0)
	f.text = fs
	f:SetNormalTexture("Interface\\Buttons\\UI-RadioButton") f:SetCheckedTexture("Interface\\Buttons\\UI-RadioButton")
end
function TEMPLATES.UICheckButtonTemplate(f)
	f:SetSize(32, 32)
	local fs = f:CreateFontString(nil, "ARTWORK", "GameFontNormalSmall")
	fs:SetPoint("LEFT", f, "RIGHT", -2, 0)
	f.Text, f.text = fs, fs
	f:SetNormalTexture("Interface\\Buttons\\UI-CheckBox-Up") f:SetCheckedTexture("Interface\\Buttons\\UI-CheckBox-Check")
end
function TEMPLATES.GiantItemButtonTemplate(f)
	f:SetSize(54, 54)
	tex(f, "EmptyBackground", "BACKGROUND", "auctionhouse-itemicon-empty"):SetAllPoints()
	tex(f, "Icon", "BORDER", nil, 50, 50):SetPoint("TOPLEFT", 2, -2)
	tex(f, "IconBorder", "OVERLAY", "auctionhouse-itemicon-border-white")
	f.IconBorder:SetPoint("TOPLEFT", f.Icon, "TOPLEFT") f.IconBorder:SetPoint("BOTTOMRIGHT", f.Icon, "BOTTOMRIGHT") f.IconBorder:Hide()
	local c = f:CreateFontString(nil, "OVERLAY", "NumberFontNormal")
	c:SetPoint("BOTTOMRIGHT", -5, 2) c:Hide()
	f.Count = c
	f:RegisterForClicks("LeftButtonUp", "RightButtonUp")
end
function TEMPLATES.ChatTabArtTemplate(f)
	f:SetSize(64, 32) f:SetAlpha(0.4)
	tex(f, "Left", "BACKGROUND", nil, 16, 32):SetPoint("BOTTOMLEFT", -2, 0)
	tex(f, "Right", "BACKGROUND", nil, 16, 32):SetPoint("BOTTOMRIGHT", 2, 0)
	tex(f, "Middle", "BACKGROUND") f.Middle:SetHeight(32)
	f.Middle:SetPoint("LEFT", f.Left, "RIGHT") f.Middle:SetPoint("RIGHT", f.Right, "LEFT")
	tex(f, "ActiveLeft", "BORDER", nil, 16, 32):SetPoint("TOPLEFT", f.Left)
	tex(f, "ActiveRight", "BORDER", nil, 16, 32):SetPoint("TOPRIGHT", f.Right)
	tex(f, "ActiveMiddle", "BORDER") f.ActiveMiddle:SetHeight(32)
	f.ActiveMiddle:SetPoint("LEFT", f.Middle, "LEFT") f.ActiveMiddle:SetPoint("RIGHT", f.Middle, "RIGHT")
	tex(f, "glow", "BORDER") f.glow:SetPoint("BOTTOMLEFT", 8, 0) f.glow:SetPoint("BOTTOMRIGHT", -8, 0) f.glow:Hide()
	tex(f, "HighlightLeft", "HIGHLIGHT", nil, 16, 32):SetPoint("TOPLEFT", f.Left)
	tex(f, "HighlightRight", "HIGHLIGHT", nil, 16, 32):SetPoint("TOPRIGHT", f.Right)
	tex(f, "HighlightMiddle", "HIGHLIGHT") f.HighlightMiddle:SetHeight(32)
	f.HighlightMiddle:SetPoint("LEFT", f.Middle, "LEFT") f.HighlightMiddle:SetPoint("RIGHT", f.Middle, "RIGHT")
end

-- The game's menus (Blizzard_Menu), acted out as its Lua does them. A generator fills a description: titles,
-- dividers, buttons (a button that holds entries is a submenu) and radios. MENU is the description of the menu that
-- is open, MENU_OWNER what opened it. MENU_PICK picks an entry of the open menu: its handler runs; as the game's
-- menu manager does, when the handler answers nothing every menu closes, and then the menu's listeners hear of the
-- pick (a dropdown button looks at which radios are ticked and writes them).
MenuResponse = { Open = 1, Refresh = 2, Close = 3, CloseAll = 4 }
LIST_DELIMITER = ", "
MENU, MENU_OWNER = nil, nil
function IsShiftKeyDown() return SHIFT == true end
local function description()
	local d = { items = {}, listeners = {} }
	function d:CreateTitle(text) self.items[#self.items + 1] = { kind = "title", text = text } end
	function d:CreateDivider() self.items[#self.items + 1] = { kind = "divider" } end
	-- The game's scrolling mode for long menus: in the game it draws every line of an add-on's menu on top of the first
	-- (seen December 18, 2026). Nothing of the add-on's may ask for it, guarded or not: the tests look at MENU_SCROLLED.
	function d:SetScrollMode() MENU_SCROLLED = true error("SetScrollMode: the game garbles an add-on's menu in this mode", 2) end
	function d:CreateButton(text, callback, data)
		if callback ~= nil and type(callback) ~= "function" then error("CreateButton: the callback must be a function", 2) end
		local e = description()
		e.kind, e.text, e.callback, e.data = "button", text, callback, data
		self.items[#self.items + 1] = e
		return e
	end
	function d:CreateRadio(text, isSelected, setSelected, data)
		if type(isSelected) ~= "function" or type(setSelected) ~= "function" then error("CreateRadio: isSelected and setSelected must be functions", 2) end
		local e = description()
		e.kind, e.text, e.isSelected, e.setSelected, e.data = "radio", text, isSelected, setSelected, data
		self.items[#self.items + 1] = e
		return e
	end
	function d:CreateCheckbox(text, isSelected, setSelected, data)
		if type(isSelected) ~= "function" or type(setSelected) ~= "function" then error("CreateCheckbox: isSelected and setSelected must be functions", 2) end
		local e = description()
		e.kind, e.text, e.isSelected, e.setSelected, e.data = "checkbox", text, isSelected, setSelected, data
		self.items[#self.items + 1] = e
		return e
	end
	return d
end
function CLOSE_MENUS()
	local was = MENU
	MENU, MENU_OWNER = nil, nil
	if was and was.closed then was.closed() end
end
-- The radios of a description that are ticked, submenus included, in order.
local function ticked(d, out)
	out = out or {}
	for _, e in ipairs(d and d.items or {}) do
		if e.kind == "radio" and e.isSelected(e.data) then out[#out + 1] = e end
		if e.items then ticked(e, out) end
	end
	return out
end
MenuUtil = {
	CreateContextMenu = function(owner, generator)
		if type(owner) ~= "table" or type(generator) ~= "function" then error("CreateContextMenu: an owner and a generator", 2) end
		local root = description()
		generator(owner, root)
		CLOSE_MENUS()
		MENU, MENU_OWNER = root, owner
		return root
	end,
}
function MENU_FIND(text, from) for _, e in ipairs((from or MENU).items) do if e.text == text then return e end end end
function MENU_PICK(text, from)
	if not MENU then error("MENU_PICK: no menu is open", 2) end
	local root = MENU
	local e = MENU_FIND(text, from)
	if not e then error("no menu entry " .. tostring(text), 2) end
	if e.kind ~= "radio" and e.kind ~= "button" and e.kind ~= "checkbox" then error("MENU_PICK: " .. tostring(text) .. " is no entry to pick", 2) end
	local response
	if e.kind == "radio" or e.kind == "checkbox" then
		response = e.setSelected(e.data)
	elseif e.callback then
		response = e.callback(e.data)
	elseif #e.items > 0 then
		return e -- a submenu: it opens, nothing is picked
	end
	if response == nil or response == MenuResponse.CloseAll or response == MenuResponse.Close then CLOSE_MENUS() end
	for _, heard in ipairs(root.listeners) do heard(root, e) end
	return e
end
-- The dropdown button: DropdownButtonMixin, as DropdownButton.lua has it. The press of the left button opens its menu
-- or closes it; the menu is made again from the generator each time it opens. The bare button has no art and writes
-- nothing: what it shows is its maker's.
function DROPDOWN(f)
	f.intrinsic = "DropdownButton"
	f._wheel = false
	function f:SetupMenu(generator)
		if type(generator) ~= "function" then error("DropdownButtonMixin:SetupMenu(generator): argument is not a function.", 2) end
		self.menuGenerator = generator
		if self:IsShown() then self:GenerateMenu() end
	end
	function f:GenerateMenu()
		if not self.menuGenerator then return end
		local root = description()
		self.menuGenerator(self, root)
		self:RegisterMenu(root)
	end
	function f:RegisterMenu(root)
		if type(root) ~= "table" then error("RegisterMenu: no description", 2) end
		self.menuDescription = root
		root.listeners[#root.listeners + 1] = function() self:SignalUpdate() end
		if self.menu then
			-- The menu is open: it is made again from the new description, without closing.
			root.closed = self.menu.closed
			self.menu = root
			MENU = root
		end
		self:SignalUpdate()
	end
	function f:GetMenuDescription() return self.menuDescription end
	function f:SignalUpdate() self:UpdateToMenuSelections(self.menuDescription, ticked(self.menuDescription)) end
	function f:Update() self:SignalUpdate() end
	function f:UpdateToMenuSelections() end
	function f:IsMenuOpen() return self.menu ~= nil end
	function f:OpenMenu()
		if not self:IsEnabled() or self:IsMenuOpen() then return end
		self:GenerateMenu()
		if not self.menuDescription then return end
		CLOSE_MENUS()
		MENU, MENU_OWNER = self.menuDescription, self
		self.menu = MENU
		MENU.closed = function() self.menu = nil end
	end
	function f:CloseMenu()
		if self.menu then CLOSE_MENUS() self.menu = nil end
		self:SignalUpdate()
	end
	function f:SetMenuOpen(open) if open then self:OpenMenu() else self:CloseMenu() end end
	f:SetScript("OnMouseDown", function(self) if IsShiftKeyDown() then return end self:SetMenuOpen(not self:IsMenuOpen()) end)
end
function CreateFrame(kind, name, parent, template, id)
	if type(kind) ~= "string" then error("CreateFrame: no kind", 2) end
	if parent ~= nil and (type(parent) ~= "table" or not parent._kind) then error("CreateFrame: the parent is not a frame", 2) end
	if kind == "DropdownButton" and NO_DROPDOWNS then error("CreateFrame: Unknown frame type: DropdownButton", 2) end
	local f = new(kind, parent, name)
	if not isFrame(f) then error("CreateFrame: " .. kind .. " is not a frame", 2) end
	if parent then parent._children[#parent._children + 1] = f end
	if kind == "Button" or kind == "CheckButton" or kind == "EditBox" or kind == "Slider" or kind == "DropdownButton" then f._mouse = true end
	if kind == "DropdownButton" then DROPDOWN(f) end
	if id then f._id = id end
	if template then
		for t in tostring(template):gmatch("[^,%s]+") do
			local build = TEMPLATES[t]
			if NO_TEMPLATES then error("CreateFrame: this client has no template " .. t, 2) end
			if not build then error("CreateFrame: the fake game has no template " .. t, 2) end
			build(f)
		end
	end
	return f
end

-- The game's own helpers the add-on calls, written to do what the client's do.
function PanelTemplates_TabResize(tab, padding, absoluteSize, minWidth, maxWidth, absoluteTextSize)
	tab.Text:SetWidth(absoluteTextSize or 0)
	local textWidth = tab.Text:GetUnboundedStringWidth()
	local width = textWidth + 20 + (padding or 0)
	local sides = tab.Left:GetWidth() + tab.Right:GetWidth()
	minWidth = minWidth or sides
	if absoluteSize then
		width = math.max(absoluteSize, sides)
		textWidth = width - 20 - (padding or 0)
	elseif maxWidth and width > maxWidth then
		width, textWidth = maxWidth, maxWidth - 20 - (padding or 0)
	elseif minWidth and width < minWidth then
		width, textWidth = minWidth, minWidth - 20 - (padding or 0)
	end
	tab.Text:SetWidth(textWidth)
	tab:SetWidth(width)
end
function PanelTemplates_DeselectTab(tab)
	tab.Left:Show() tab.Middle:Show() tab.Right:Show()
	tab:Enable()
	tab.Text:SetPoint("CENTER", tab, "CENTER", (tab.deselectedTextX or 0), tab.deselectedTextY or 2)
	tab.LeftActive:Hide() tab.MiddleActive:Hide() tab.RightActive:Hide()
end
function PanelTemplates_SelectTab(tab)
	tab.Left:Hide() tab.Middle:Hide() tab.Right:Hide()
	tab:Disable()
	tab:SetDisabledFontObject(GameFontHighlightSmall)
	tab.Text:SetPoint("CENTER", tab, "CENTER", (tab.selectedTextX or 0), tab.selectedTextY or -3)
	tab.LeftActive:Show() tab.MiddleActive:Show() tab.RightActive:Show()
end
-- As the client's: counting a window's tabs also sets each one three to the right of the one before, tops level. The
-- anchors a window's XML gave its tabs are not cleared first: in the game the tabs then stand three apart (measured
-- on a screenshot of the auction window), which is what the later anchor gives here.
function PanelTemplates_AnchorTabs(frame)
	for i = 2, frame.numTabs do
		frame.Tabs[i]:SetPoint("TOPLEFT", frame.Tabs[i - 1], "TOPRIGHT", 3, 0)
	end
end
function PanelTemplates_SetNumTabs(frame, n) frame.numTabs = n PanelTemplates_AnchorTabs(frame) end
function PanelTemplates_GetSelectedTab(frame) return frame.selectedTab end
function PanelTemplates_UpdateTabs(frame)
	if frame.selectedTab then
		for i = 1, frame.numTabs do
			local tab = frame.Tabs[i]
			if i == frame.selectedTab then PanelTemplates_SelectTab(tab) else PanelTemplates_DeselectTab(tab) end
		end
	end
end
function PanelTemplates_SetTab(frame, id) frame.selectedTab = id PanelTemplates_UpdateTabs(frame) end
NineSliceUtil = { ApplyLayoutByName = function(frame, name) if type(name) ~= "string" then error("ApplyLayoutByName: no layout name", 2) end frame._layout = name end }
SOUNDKIT = setmetatable({}, { __index = function(_, k) return k end })
SOUNDS = {}
function PlaySound(kit) if kit == nil then error("PlaySound: no sound", 2) end SOUNDS[#SOUNDS + 1] = kit end
SEARCH = "Search"
-- The art the client has: every name, unless a test takes some away (NO_ATLAS[name] = true).
NO_ATLAS = {}
C_Texture = { GetAtlasInfo = function(name) if type(name) ~= "string" then error("GetAtlasInfo: no name", 2) end if NO_ATLAS[name] or NO_ATLAS["*"] then return nil end return { width = ATLAS[name] and ATLAS[name][1] or 16, height = ATLAS[name] and ATLAS[name][2] or 16 } end }
function BreakUpLargeNumbers(n) local s = tostring(math.floor(reveal(n))) local out = s:reverse():gsub("(%d%d%d)", "%1,"):reverse() return (out:gsub("^,", "")) end
-- The game's colour objects (ColorMixin's): r, g, b, a and their readers.
local Color = {}
Color.__index = Color
function Color:GetRGB() return self.r, self.g, self.b end
function Color:GetRGBA() return self.r, self.g, self.b, self.a or 1 end
function CreateColor(r, g, b, a)
	if type(r) ~= "number" or type(g) ~= "number" or type(b) ~= "number" or (a ~= nil and type(a) ~= "number") then error("CreateColor: numbers", 2) end
	return setmetatable({ r = r, g = g, b = b, a = a }, Color)
end
ITEM_QUALITY_COLORS = { [0] = { r = 0.62, g = 0.62, b = 0.62 }, { r = 1, g = 1, b = 1 }, { r = 0.12, g = 1, b = 0 }, { r = 0, g = 0.44, b = 0.87 }, { r = 0.64, g = 0.21, b = 0.93 }, { r = 1, g = 0.5, b = 0 } }
CURSOR = nil -- the bag slot of the item in hand: { bag, slot }
C_Cursor = { GetCursorItem = function() if CURSOR then local c = CURSOR return { GetBagAndSlot = function() return c[1], c[2] end } end end }
function ClearCursor() CURSOR = nil end
function AbbreviateLargeNumbers(v)
	local n, secret = reveal(v)
	local text
	if n >= 1e6 then text = string.format("%.1f M", n / 1e6) elseif n >= 1e5 then text = string.format("%d K", math.floor(n / 1e3)) elseif n ~= math.floor(n) then text = string.format("%.1f", n) else text = tostring(math.floor(n)) end
	return secret and SECRET(text) or text
end
function hooksecurefunc(a, b, c)
	local t, k, fn = _G, a, b
	if type(a) == "table" then t, k, fn = a, b, c end
	local old = t[k]
	if type(old) ~= "function" then error("hooksecurefunc: no function " .. tostring(k), 2) end
	t[k] = function(...) local r = table.pack(old(...)) fn(...) return unpack(r, 1, r.n) end
end
function GetTime() return NOW end
time = function() return 1794000000 + math.floor(NOW) end
function strsplit(sep, s) local out = {} for part in (s .. sep):gmatch("(.-)%" .. sep) do out[#out + 1] = part end return (unpack or table.unpack)(out) end
function GetLocale() return "enUS" end
function geterrorhandler() return function(e) error(e, 0) end end
strtrim = function(s) return (s:gsub("^%s+", ""):gsub("%s+$", "")) end
PRINTS = {}
print = function(...) local t = {} for i = 1, select("#", ...) do t[#t + 1] = tostring((select(i, ...))) end PRINTS[#PRINTS + 1] = table.concat(t, " ") end
SlashCmdList = {}

UIParent = CreateFrame("Frame", "UIParent")
UIParent._fixed = { 0, 0, SCREEN_W, SCREEN_H }
GameTooltip = new("GameTooltip", UIParent, "GameTooltip")
GameTooltip._shown = false
TIP = {} -- what the tooltip was last asked to show
local function tip(kind) return function(self, ...) plainOnly("GameTooltip:" .. kind, ...) TIP = { kind, ... } end end
Widget.GameTooltip.SetOwner = function(self, owner, anchor) if type(owner) ~= "table" or not owner._kind then error("GameTooltip:SetOwner: no owner", 2) end self._owner = owner TIP = {} end
Widget.GameTooltip.SetText, Widget.GameTooltip.AddLine, Widget.GameTooltip.AddDoubleLine = tip("SetText"), function(self, ...) TIP[#TIP + 1] = (...) end, function(self, a, b) TIP[#TIP + 1] = tostring(a) .. " " .. tostring(b) end
Widget.GameTooltip.SetBagItem, Widget.GameTooltip.SetHyperlink, Widget.GameTooltip.SetItemByID, Widget.GameTooltip.SetItemKey = tip("SetBagItem"), tip("SetHyperlink"), tip("SetItemByID"), tip("SetItemKey")
Widget.GameTooltip.SetSpellByID = tip("SetSpellByID")
-- The lines the tooltip holds. A spell the client knows fills it; UNKNOWN_SPELLS plays a client that does not.
Widget.GameTooltip.NumLines = function(self) if TIP[1] == "SetSpellByID" then return UNKNOWN_SPELLS and 0 or 1 end return math.max(0, #TIP - 1) end
Widget.GameTooltip.GetOwner = function(self) return self._owner end
Widget.GameTooltip.IsOwned = function(self, o) return self._owner == o end
function GameTooltip_SetTitle(t, text) t:SetText(text) end

-- Time, events and input ---------------------------------------------------------------------------------------------
local timers = {}
C_Timer = {
	After = function(delay, fn) if type(fn) ~= "function" then error("C_Timer.After: no function", 2) end timers[#timers + 1] = { due = NOW + (delay or 0), fn = fn } end,
	NewTicker = function(every, fn) local t = { every = every, fn = fn } t.due = NOW + every timers[#timers + 1] = t function t:Cancel() self.dead = true end return t end,
}
function FLUSH()
	for _ = 1, 50 do
		local due, rest = {}, {}
		for _, t in ipairs(timers) do if t.dead then elseif t.due <= NOW then due[#due + 1] = t else rest[#rest + 1] = t end end
		timers = rest
		if #due == 0 then return end
		for _, t in ipairs(due) do
			t.fn(t)
			if t.every and not t.dead then t.due = NOW + t.every timers[#timers + 1] = t end
		end
	end
end
--- Moves the clock, a step at a time: timers fall due, and every visible frame's OnUpdate runs.
function ADVANCE(seconds, step)
	step = step or 1
	for _ = 1, math.floor(seconds / step + 0.5) do
		NOW = NOW + step
		FLUSH()
		for i = 1, #ALL do
			local f = ALL[i]
			if f._scripts.OnUpdate and f:IsVisible() then f._scripts.OnUpdate(f, step) end
		end
	end
end
function FIRE(e, ...)
	local list = {}
	for i, f in ipairs(events[e] or {}) do list[i] = f end
	for _, f in ipairs(list) do run(f, "OnEvent", e, ...) end
end
local function contains(o, x, y) local l, b, w, h = rect(o) return l and x >= l and x <= l + w and y >= b and y <= b + h end
--- The frame a click at x, y lands on: the highest of the visible ones that take the mouse.
function TOPMOST(x, y)
	local best, bs, bl, bn
	for i = 1, #ALL do
		local f = ALL[i]
		if isFrame(f) and f._mouse and f:IsVisible() and f._kind ~= "GameTooltip" and contains(f, x, y) then
			local s, l = STRATA[f:GetFrameStrata()], f:GetFrameLevel()
			if not best or s > bs or (s == bs and (l > bl or (l == bl and f._n > bn))) then best, bs, bl, bn = f, s, l, f._n end
		end
	end
	return best
end
local function label(o) return tostring(o._name or (o._label and ("the button " .. o._label)) or o._kind) end
--- A click of the mouse on a button: it must be visible, on screen and on top; a disabled button takes none.
function CLICK(b, button)
	if not b then error("CLICK: no button", 2) end
	if not b:IsVisible() then error("CLICK: " .. label(b) .. " is not visible", 2) end
	local x, y = b:GetCenter()
	if not x then error("CLICK: " .. label(b) .. " has no place on screen", 2) end
	local top = TOPMOST(x, y)
	if top ~= b then error("CLICK: " .. label(b) .. " is under " .. (top and label(top) or "nothing that takes the mouse"), 2) end
	-- As the game: the click raises the frame it belongs to that is made to be raised.
	local up = b
	while up do
		if isFrame(up) and up._toplevel then up:Raise() break end
		up = up._parent
	end
	-- As the game's menus: a mouse button pressed anywhere but on the menu's owner closes the open menu.
	if MENU and MENU_OWNER ~= b then CLOSE_MENUS() end
	if b._off then return false end
	button = button or "LeftButton"
	-- A button gets the clicks it registered for: the left one unless it says otherwise.
	local takes = b._clicks == nil and button == "LeftButton"
	for _, c in ipairs(b._clicks or {}) do
		if c == "AnyUp" or c == "AnyDown" or c == button .. "Up" or c == button .. "Down" then takes = true end
	end
	if not takes then error("CLICK: " .. label(b) .. " takes no " .. button .. " click (RegisterForClicks)", 2) end
	-- The press and the release reach the frame before the click does.
	run(b, "OnMouseDown", button)
	run(b, "OnMouseUp", button, true)
	if b._kind == "CheckButton" then b._checked = not b._checked end
	run(b, "PreClick", button, false)
	run(b, "OnClick", button, false)
	run(b, "PostClick", button, false)
	return true
end
--- Typing into an edit box (the text replaces what was there), and Enter.
function TYPE(e, text)
	if not e:IsVisible() then error("TYPE: the box is not visible", 2) end
	text = tostring(text)
	if e._numeric then text = text:gsub("%D", "") end
	if e._max and e._max > 0 then text = text:sub(1, e._max) end
	e._text = text
	changed(e, true)
end
function ENTER(e) run(e, "OnEnterPressed") end
function OVER(f) if HOVER and HOVER ~= f then local was = HOVER HOVER = nil run(was, "OnLeave") end HOVER = f if f then run(f, "OnEnter") end end
function WHEEL(f, delta) if not f._wheel then error("WHEEL: the frame takes no mouse wheel", 2) end run(f, "OnMouseWheel", delta) end

-- The drawing --------------------------------------------------------------------------------------------------------
local LAYER = { BACKGROUND = 1, BORDER = 2, ARTWORK = 3, OVERLAY = 4, HIGHLIGHT = 5 }
local function esc(s) return (tostring(s):gsub('[%c"\\]', function(c) return string.format("\\u%04x", c:byte()) end)) end
--- Everything visible under root, back to front, as JSON for draw.py: frames, textures and texts with their places.
function DUMP(root)
	local frames = {}
	for i = 1, #ALL do
		local f = ALL[i]
		if isFrame(f) and f:IsVisible() and f._kind ~= "GameTooltip" then
			local o, inside = f, false
			while o do if o == root then inside = true break end o = o._parent end
			if inside then frames[#frames + 1] = f end
		end
	end
	table.sort(frames, function(a, b)
		local sa, sb = STRATA[a:GetFrameStrata()], STRATA[b:GetFrameStrata()]
		if sa ~= sb then return sa < sb end
		local la, lb = a:GetFrameLevel(), b:GetFrameLevel()
		if la ~= lb then return la < lb end
		return a._n < b._n
	end)
	local out = {}
	local function clipOf(o)
		-- The nearest ancestor that clips: a scroll frame, or a frame told to clip its children.
		local p = o._parent
		while p do
			if p._kind == "ScrollFrame" or p._clips then local l, b, w, h = rect(p) if l then return string.format("[%.1f,%.1f,%.1f,%.1f]", l, b, w, h) end end
			p = p._parent
		end
		return "null"
	end
	for _, f in ipairs(frames) do
		local l, b, w, h = rect(f)
		if l then
			local clip = clipOf(f)
			local alpha = effAlpha(f)
			out[#out + 1] = string.format('{"k":"frame","kind":"%s","x":%.1f,"y":%.1f,"w":%.1f,"h":%.1f,"mouse":%s,"clip":%s,"name":"%s"}', f._kind, l, b, w, h, f._mouse and "true" or "false", clip, esc(f._name or ""))
			local regions = {}
			if f._kind == "CheckButton" and f._ct then f._ct._shown, f._ct._layer = f._checked and true or false, "OVERLAY" end
			for _, r in ipairs(f._regions) do if r._shown and r._layer ~= "HIGHLIGHT" and r._kind ~= "MaskTexture" then regions[#regions + 1] = r end end
			table.sort(regions, function(x, y)
				local lx, ly = LAYER[x._layer or "ARTWORK"], LAYER[y._layer or "ARTWORK"]
				if lx ~= ly then return lx < ly end
				if (x._sub or 0) ~= (y._sub or 0) then return (x._sub or 0) < (y._sub or 0) end
				return x._n < y._n
			end)
			for _, r in ipairs(regions) do
				local rl, rb, rw, rh = rect(r)
				if rl and r._shown then
					local a = alpha * (reveal(r._alpha) or 1)
					if r._kind == "FontString" then
						local text = visible((reveal(r._text)))
						if text ~= "" then
							local c = r._tc or { 1, 1, 1, 1 }
							local nw = natural(r)
							out[#out + 1] = string.format('{"k":"text","x":%.1f,"y":%.1f,"w":%.1f,"h":%.1f,"t":"%s","s":%.1f,"c":[%.2f,%.2f,%.2f,%.2f],"j":"%s","nw":%.1f,"wrap":%s,"clip":%s}', rl, rb, rw, rh, esc(text), r._size or 12, c[1], c[2], c[3], (c[4] or 1) * a, r._jh or "CENTER", nw, r._wrap == false and "false" or "true", clip)
						end
					else
						local c = r._fill or r._color or { 1, 1, 1, 1 }
						local barOf = (f._kind == "StatusBar" and f._bar == r) and 1 or 0
						if barOf == 1 then
							local lo, hi, v = reveal(f._lo) or 0, reveal(f._hi) or 1, reveal(f._value) or 0
							rw = (hi > lo) and rw * math.max(0, math.min(1, (v - lo) / (hi - lo))) or 0
							c = f._barColor or c
						end
						out[#out + 1] = string.format('{"k":"tex","x":%.1f,"y":%.1f,"w":%.1f,"h":%.1f,"a":"%s","f":"%s","fill":%s,"c":[%.2f,%.2f,%.2f,%.2f],"blend":"%s","clip":%s}', rl, rb, rw, rh, esc(r._atlas or ""), esc(r._tex or ""), r._fill and "true" or "false", c[1] or 1, c[2] or 1, c[3] or 1, (c[4] or 1) * a, r._blend or "", clip)
					end
				end
			end
			if f._kind == "EditBox" then
				local c = f._tc or { 1, 1, 1, 1 }
				out[#out + 1] = string.format('{"k":"text","x":%.1f,"y":%.1f,"w":%.1f,"h":%.1f,"t":"%s","s":%.1f,"c":[%.2f,%.2f,%.2f,1],"j":"%s","nw":0,"wrap":false,"clip":%s}', l + (f._insets and f._insets[1] or 4), b, w - (f._insets and (f._insets[1] + f._insets[2]) or 8), h, esc(f._text or ""), f._size or 12, c[1], c[2], c[3], f._jh or "LEFT", clip)
			end
		end
	end
	return "[" .. table.concat(out, ",\n") .. "]"
end

--- What the fake did not act out: for the test's report.
function REPORT()
	local m, a = {}, {}
	for k in pairs(MISSING) do m[#m + 1] = k end
	for k in pairs(UNKNOWN_ATLAS) do a[#a + 1] = k end
	table.sort(m) table.sort(a)
	return table.concat(m, " "), table.concat(a, " ")
end
