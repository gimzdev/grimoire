#!/usr/bin/env python3
"""Draws what the fake game shows (the JSON of DUMP in game.lua) as a PNG, to look a layout over without the game.

    python3 -I draw.py dump.json out.png X Y W H [SCALE]

X, Y, W, H: the part of the screen to draw, in the game's units, from its bottom left. The game's art is not here: each
texture is a flat shape in the colour of what it stands for (a red button, a dark tab, a coin), which is enough to see
places, sizes, overlaps and text that does not fit. Text cut short by its box is underlined in red.
"""
import json
import sys
from PIL import Image, ImageDraw, ImageFont

FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def colour_of(tex):
    """(fill, outline) for a texture: by its atlas or file name, tinted by its vertex colour when it is a plain fill."""
    r, g, b, a = tex["c"]
    if tex["fill"]:
        return (int(r * 255), int(g * 255), int(b * 255), int(a * 255)), None
    name = (tex["a"] or tex["f"] or "").lower().replace("\\", "/")
    alpha = int(a * 255)
    rules = [
        ("toptilestreaks", (255, 255, 255, 7), None), ("rowstripe-1", (255, 255, 255, 14), None), ("rowstripe-2", (255, 255, 255, 5), None),
        ("row-select", (242, 182, 64, 70), (242, 182, 64, 160)), ("row-highlight", (255, 255, 255, 20), None),
        ("auctionhouse-background", (14, 14, 16, 255), None), ("itemheaderframe", (30, 26, 20, 255), (150, 120, 60, 255)),
        ("activetab", (74, 62, 40, 255), None), ("uiframe-tab", (38, 33, 27, 255), None),
        ("inputfield", (4, 4, 4, 255), None), ("search-border", (4, 4, 4, 255), None),
        ("coin-gold", (255, 205, 50, 255), None), ("coin-silver", (205, 205, 215, 255), None), ("coin-copper", (205, 125, 70, 255), None),
        ("magnifyingglass", (150, 150, 150, 255), None), ("checkmark", (90, 220, 90, 255), None), ("sortarrow", (255, 210, 0, 255), None),
        ("ui-panel-button", (120, 16, 10, 255), None), ("ui-background-rock", (26, 24, 22, 255), None),
        ("ui-background-marble", (16, 16, 18, 255), None), ("columntabs", (44, 40, 34, 255), None),
        ("whiteiconframe", None, (int(r * 255), int(g * 255), int(b * 255), 255)), ("quickslot", None, (70, 70, 70, 255)),
        ("itemicon-border", None, (int(r * 255), int(g * 255), int(b * 255), 255)), ("itemicon-empty", (10, 10, 10, 255), (70, 70, 70, 255)),
        ("itemicon-small-border", None, (int(r * 255), int(g * 255), int(b * 255), 255)),
        ("radiobutton", (30, 30, 30, 255), (200, 160, 60, 255)), ("checkbox-check", (255, 210, 0, 255), None),
        ("checkbox", (30, 30, 30, 255), (200, 160, 60, 255)), ("chatframetab-selected", (255, 210, 0, 40), None),
        ("chatframetab", (0, 0, 0, 150), (90, 90, 90, 200)), ("damagemeters", (0, 0, 0, 120), None),
        ("white8x8", (int(r * 255), int(g * 255), int(b * 255), alpha), None), ("statusbar", (int(r * 255), int(g * 255), int(b * 255), alpha), None),
        ("icon", (90, 110, 150, 255), (0, 0, 0, 255)), ("iconshape", (0, 0, 0, 230), None),
    ]
    for key, fill, outline in rules:
        if key in name:
            if fill is None:
                return (0, 0, 0, 0), outline
            f = (fill[0], fill[1], fill[2], min(fill[3], alpha) if key not in ("white8x8", "statusbar") else fill[3])
            return f, outline
    if name == "":
        return None, None
    return (200, 0, 200, 90), (255, 0, 255, 255)  # art the drawing does not know: stands out


def main():
    data = json.load(open(sys.argv[1], encoding="utf-8"))
    out = sys.argv[2]
    x0, y0, w, h = (float(v) for v in sys.argv[3:7])
    scale = float(sys.argv[7]) if len(sys.argv) > 7 else 1.5
    img = Image.new("RGBA", (int(w * scale), int(h * scale)), (40, 52, 44, 255))
    fonts = {}

    def font(size, bold=False):
        key = (round(size * scale * 0.84), bold)
        if key not in fonts:
            fonts[key] = ImageFont.truetype(BOLD if bold else FONT, max(6, key[0]))
        return fonts[key]

    def box(item):
        left = (item["x"] - x0) * scale
        top = (y0 + h - (item["y"] + item["h"])) * scale
        return left, top, left + item["w"] * scale, top + item["h"] * scale

    def clip_box(item):
        c = item.get("clip")
        if not c:
            return None
        left = (c[0] - x0) * scale
        top = (y0 + h - (c[1] + c[3])) * scale
        return (int(left), int(top), int(left + c[2] * scale), int(top + c[3] * scale))

    for item in data:
        kind = item["k"]
        if kind == "frame":
            continue
        l, t, r, b = box(item)
        if r <= l and kind == "tex":
            continue
        layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        if kind == "tex":
            fill, outline = colour_of(item)
            if fill is None:
                continue
            name = (item["a"] or "").lower()
            if name.startswith("coin-"):
                d.ellipse([l, t, r, b], fill=fill, outline=(0, 0, 0, 255))
            else:
                d.rectangle([l, t, max(l, r - 1), max(t, b - 1)], fill=fill, outline=outline)
        else:
            f = font(item["s"])
            text = item["t"].replace("\x01", "●")
            c = item["c"]
            col = (int(c[0] * 255), int(c[1] * 255), int(c[2] * 255), int(max(0.0, min(1.0, c[3])) * 255))
            width = r - l
            lines, cut = [], False
            for para in text.split("\n"):
                if item["wrap"] and width > 4 and item["nw"] > item["w"] + 0.5:
                    words, cur = para.split(" "), ""
                    for word in words:
                        trial = (cur + " " + word).strip()
                        if d.textlength(trial, font=f) <= width or not cur:
                            cur = trial
                        else:
                            lines.append(cur)
                            cur = word
                    lines.append(cur)
                else:
                    if width > 4 and item["nw"] > item["w"] + 0.5 and d.textlength(para, font=f) > width + 1:
                        cut = True
                        while para and d.textlength(para + "...", font=f) > width:
                            para = para[:-1]
                        para += "..."
                    lines.append(para)
            line_h = item["s"] * scale * 1.15
            total = line_h * len(lines)
            y = t + ((b - t) - total) / 2 if (b - t) > total else t
            for line in lines:
                tw = d.textlength(line, font=f)
                x = l if item["j"] == "LEFT" else (r - tw if item["j"] == "RIGHT" else l + (width - tw) / 2)
                d.text((x + 1, y + 1), line, font=f, fill=(0, 0, 0, col[3]))
                d.text((x, y), line, font=f, fill=col)
                if cut:
                    d.line([x, y + line_h, x + tw, y + line_h], fill=(255, 40, 40, 255), width=2)
                y += line_h
        cb = clip_box(item)
        if cb:
            mask = Image.new("L", img.size, 0)
            ImageDraw.Draw(mask).rectangle(cb, fill=255)
            layer.putalpha(Image.composite(layer.getchannel("A"), Image.new("L", img.size, 0), mask))
        img = Image.alpha_composite(img, layer)
    img.convert("RGB").save(out)


if __name__ == "__main__":
    main()
