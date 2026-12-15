"""Original linework and stencils. Coordinates are local to each trimmed UV island."""

from PIL import Image, ImageDraw

INK = (41, 49, 48)
MILK = (222, 221, 200)
GOLD = (227, 146, 49)
SAGE = (80, 94, 78)
DARK = (34, 41, 41)

# Seven-unit drafting alphabet. Single stroke paths, optional pen-up with space.
# Kept here so the markings are all editable and need no external fonts.
GLYPHS = {
    "0": "100105164655514010 5105", "1": "022026 0646", "2": "011040515241040555",
    "3": "004051524323 4354554606", "4": "46400454", "5": "500002425354554606",
    "6": "5010010516465554430312", "7": "00505126", "8": "104051524313020110 130415455443",
    "9": "5646105151100102134352", "A": "060110405156 0353", "B": "06004051524303 4354554606",
    "C": "51100105164655", "D": "06004051554606", "E": "50000656 0343",
    "F": "500006 0343", "G": "51401001051646555333", "H": "0006 0353 5056",
    "I": "0040 2026 0646", "J": "505546160504", "K": "0006 5004 2356",
    "L": "000656", "M": "0600235056", "N": "06005650", "O": "104051554616050110",
    "P": "06004051524303", "Q": "104051554616050110 3356", "R": "06004051524303 2356",
    "S": "50100102134354554606", "T": "0050 2026", "U": "000516465550", "V": "002650",
    "W": "00051623465550", "X": "0056 0650", "Y": "002350 2326", "Z": "00500656",
    "/": "0650", "-": "0343", ".": "0516", " ": "",
}


def legend(pen, xy, words, scale=2, fill=INK, width=2, tracking=3):
    x, y = xy
    for char in words:
        for path in GLYPHS[char].split():
            points = [(x + int(i) * scale, y + int(j) * scale) for i, j in zip(path[::2], path[1::2])]
            pen.line(points, fill, width, joint="curve")
        x += (5 + tracking) * scale


def emblem(pen, x, y, scale, color):
    # Two staggered facets form the broken peak repeated on the spine.
    for path in (((0, 25), (12, 1), (18, 1), (11, 16), (21, 16), (25, 25)),
                 ((13, 14), (20, 1), (32, 25), (27, 25), (21, 14))):
        pen.polygon([(x + a * scale, y + b * scale) for a, b in path], color)


def identity(pen):
    """The five large glyphs are custom filled outlines with open stencil bridges."""
    pen.polygon([(394, 95), (414, 75), (545, 75), (545, 206), (525, 226), (394, 226)], INK)
    emblem(pen, 405, 96, 4, GOLD)
    pen.rectangle((405, 210, 436, 214), MILK)
    pen.rectangle((440, 210, 451, 214), MILK)
    pen.rectangle((455, 210, 474, 214), MILK)
    pen.polygon([(594, 75), (623, 75), (641, 167), (661, 75), (687, 75), (707, 167),
                 (724, 75), (754, 75), (722, 210), (693, 210), (674, 125), (655, 210), (626, 210)], INK)
    pen.polygon([(769, 75), (802, 75), (880, 210), (846, 210)], INK)
    pen.polygon([(846, 75), (880, 75), (830, 154), (817, 124)], INK)
    pen.polygon([(769, 210), (802, 210), (838, 147), (821, 122)], INK)
    pen.rectangle((904, 129, 970, 153), INK)
    pen.polygon([(990, 96), (1028, 75), (1049, 75), (1049, 210), (1018, 210), (1018, 110), (990, 124)], INK)
    pen.polygon([(1081, 75), (1185, 75), (1185, 100), (1136, 210), (1103, 210),
                 (1153, 101), (1081, 101)], INK)
    for x in (673, 824, 1139):
        pen.line((x, 74, x, 211), (0, 0, 0, 0), 3)
    legend(pen, (596, 224), "NORTHLINE   /   WX SERIES", 2, INK, 3, tracking=4)
    pen.rectangle((1075, 222, 1184, 235), SAGE)


def inventory(pen, x, y, rev):
    """Ink, foil label, alignment fiducials and variable serial bars."""
    pen.polygon([(x, y), (x+186, y), (x+202, y+16), (x+202, y+79), (x, y+79)], INK)
    legend(pen, (x+10, y+10), "NL-17" + rev, 3, MILK, 3)
    legend(pen, (x+11, y+39), "WORKS / 07", 1.4, MILK, 2)
    legend(pen, (x+11, y+58), "NORTHLINE", 1.4, MILK, 2)
    for i, bar in enumerate("11011010010101001101101001111010"):
        if bar == "1":
            pen.rectangle((x+121+i*2, y+38, x+122+i*2, y+67), MILK)
    pen.rectangle((x+153, y+10, x+181, y+26), GOLD)


class Typesetter:
    """Render rotated and curved edges above delivery resolution before reducing."""
    def __init__(self, size, scale=3):
        self.scale = scale
        self.size = size
        self.art = Image.new("RGBA", tuple(n*scale for n in size))
        self.pen = ImageDraw.Draw(self.art)

    def coords(self, xy):
        return [(x*self.scale, y*self.scale) for x, y in xy]

    def line(self, xy, fill, width, joint="curve"):
        points = xy if isinstance(xy[0], tuple) else zip(xy[::2], xy[1::2])
        self.pen.line(self.coords(points), fill, width*self.scale, joint=joint)

    def polygon(self, xy, color):
        self.pen.polygon(self.coords(xy), color)

    def rectangle(self, box, color):
        self.pen.rectangle(tuple(n*self.scale for n in box), color)

    def ellipse(self, box, color):
        self.pen.ellipse(tuple(n*self.scale for n in box), color)

    def proof(self):
        return self.art.resize(self.size, Image.Resampling.LANCZOS)


def letterpress(ink, x, y, reverse, art):
    graphic = art.transpose(Image.Transpose.ROTATE_180) if reverse else art
    ink.alpha_composite(graphic, (x-graphic.width//2, y-graphic.height//2))


def side(ink, cy, reverse):
    title = Typesetter((1240, 256))
    identity(title)
    # Resolve the original vector outlines only once at final atlas density.
    box = tuple(n*title.scale for n in (380, 64, 1200, 245))
    plate = title.art.resize((598, 132), Image.Resampling.LANCZOS, box=box)
    offset = 15 if reverse else -15
    letterpress(ink, 1477, cy+offset, reverse, plate)

    sign = Typesetter((218, 112))
    sign.polygon([(5, 103), (59, 7), (114, 103)], GOLD)
    sign.line((19, 95, 59, 22, 100, 95, 19, 95), DARK, 5)
    sign.polygon([(53, 48), (65, 48), (63, 72), (55, 72)], DARK)
    sign.ellipse((54, 77, 64, 87), DARK)
    legend(sign, (130, 37), "NL/7", 2.5, MILK, 3)
    legend(sign, (130, 63), "V-14", 2, MILK, 2)
    sign.rectangle((130, 90, 206, 95), MILK)
    letterpress(ink, 792, cy, reverse, sign.proof())

    label = Typesetter((218, 132))
    inventory(label, 8, 6, "B" if reverse else "A")
    label.line((8, 99, 210, 99), INK, 2)
    legend(label, (9, 111), "NL / 173-24", 2, INK, 2, tracking=4)
    letterpress(ink, 2787, cy, reverse, label.proof())


def seat(line, coat, x, y, r=6):
    """A shallow circular rebate with a small recessed center and stamped rim."""
    line.ellipse((x-r, y-r, x+r, y+r), outline=218, width=2)
    line.ellipse((x-2, y-2, x+2, y+2), 247)
    coat.ellipse((x-r, y-r, x+r, y+r), 96)
    coat.ellipse((x-2, y-2, x+2, y+2), 43)


def shell_panel(cy, line, coat, joint, pen):
    # Recesses are short and spaced. Their shading is baked from the relief,
    # so moving highlights catch a rolling bevel.
    frame = [(624, cy-75), (652, cy-103), (932, cy-103), (945, cy-90),
             (945, cy+75), (917, cy+103), (637, cy+103), (624, cy+90)]
    line.line(frame+[frame[0]], 238, 3)
    coat.polygon(frame, 43)
    for x in (644, 925):
        for y in (cy-60, cy+60):
            seat(line, coat, x, y)
    for y, s in ((cy-1, -1), (cy+1, 1)):
        line.line((607, y+s*151, 719, y+s*151, 731, y+s*139, 895,
                   y+s*139, 907, y+s*151, 965, y+s*151), 211, 3)
        seam = [(969, y+s*143), (1136, y+s*143), (1158, y+s*165),
                (1707, y+s*165), (1731, y+s*141), (2047, y+s*141)]
        line.line(seam, 225, 3)
        coat.polygon(seam+[(2047, y+s*263), (969, y+s*263)], 103)
        line.line((2593, y+s*151, 2691, y+s*151, 2706, y+s*136, 2993, y+s*136), 207, 3)
        for x in (1080, 1825, 1887, 2464, 2657, 2932):
            seat(line, coat, x, y+s*110)
        for x in (998, 2019, 2082, 2624, 2963):
            for dy in (48, 120):
                seat(line, coat, x, y+s*dy, 5)
        # Recessed registration plates on the main shell.
        lo, hi = sorted((y+s*8, y+s*62))
        line.rounded_rectangle((1080, lo, 1102, hi), radius=7, outline=206, width=2)
        pen.rectangle((1088, lo+15, 1094, hi-15), SAGE)
    # Sockets and trim along the illustrated surface. Occlusion and grime
    # extend out from each footprint independently, with no cast shadows.
    joint.polygon([(2181, cy-22), (2217, cy-59), (2466, cy-59), (2498, cy-27),
                   (2498, cy+27), (2466, cy+59), (2217, cy+59), (2181, cy+22)], 195)
    for x, delta in ((1872, -12), (1910, 12)):
        pen.line((x+delta, cy-19, x, cy-19, x, cy+20, x+delta, cy+20), SAGE, 4)
    pen.line((1891, cy-28, 1891, cy+29), GOLD, 9)


def shell(ink, recess, contact, tint):
    # Pixel X follows the UV strip. No print crosses its concealed bottom join.
    line = ImageDraw.Draw(recess)
    joint = ImageDraw.Draw(contact)
    coat = ImageDraw.Draw(tint)
    coat.rectangle((504, 0, 967, 1056), 98)
    coat.rectangle((2052, 0, 2587, 1056), 112)
    coat.rectangle((2588, 0, 2993, 1056), 134)
    for x in (610, 967, 2051, 2539, 2602, 2989):
        joint.line((x, 0, x, 1056), 229, 13)
    for cy, reverse in ((264, True), (792, False)):
        side(ink, cy, reverse)
        shell_panel(cy, line, coat, joint, ImageDraw.Draw(ink))
    joint.polygon([(1148, 528), (1300, 471), (2681, 471), (2860, 528),
                   (2681, 585), (1300, 585)], 214)
    for y in (130, 926):
        joint.polygon([(1018, y), (1115, y-29), (2000, y-29), (2110, y-14),
                       (2480, y-14), (2520, y), (2480, y+14), (2110, y+14),
                       (2000, y+29), (1115, y+29)], 187)
    for y in (0, 1056):
        joint.polygon([(686, y), (762, y-35), (2061, y-35), (2160, y),
                       (2061, y+35), (762, y+35)], 187)


def plate(name, ink, recess, contact, tint):
    w, h = ink.size
    pen = ImageDraw.Draw(ink)
    line = ImageDraw.Draw(recess)
    joint = ImageDraw.Draw(contact)
    coat = ImageDraw.Draw(tint)
    if name == "SPINE":
        strip = Typesetter((w, h))
        emblem(strip, 53, 38, 2.5, MILK)
        legend(strip, (175, 53), "WX-17 / NL-07", 4, MILK, 4)
        strip.rectangle((1054, 49, 1251, 83), GOLD)
        for x in (147, 620, 1003):
            line.line((w-x, 0, w-x, h), 232, 3)
        ink.alpha_composite(strip.proof().transpose(Image.Transpose.ROTATE_180))
        return

    # Place the crest below the clipped corner, clear of both panel seams.
    wing = name == "WING"
    c = 1803 if wing else 333
    emblem(pen, c-66, 261 if wing else 299, 4.2, INK if wing else MILK)
    end = 1581 if wing else 426
    chamfer = [(end, 0), (end, 408), (end+37, 445), (end+37, h)]
    line.line(chamfer, 232, 4)
    coat.polygon(chamfer+[(w, h), (w, 0)], 93 if wing else 116)
    line.line((0, 466, w, 466), 212, 3)
    joint.rectangle((0, 0, w, h), outline=222, width=8)
    if wing:
        line.line((490, 0, 490, h), 234, 5)
        for y in (144, 354):
            line.rounded_rectangle((602, y, 836, y+80), radius=14, outline=207, width=3)
            for x in (624, 815):
                seat(line, coat, x, y+40, 9)
        for x in (549, 911, 1139, 1439, 1540):
            seat(line, coat, x, 493, 7)
    else:
        for x in (237, 396):
            seat(line, coat, x, 431, 8)
    x = 1834 if wing else 365
    pen.rectangle((x-53, 489, x+53, 525), GOLD)
    pen.rectangle((x-72, 489, x-61, 525), INK)


def masks(name, size):
    ink = Image.new("RGBA", size)
    recess = Image.new("L", size)
    contact = Image.new("L", size)
    tint = Image.new("L", size, 128)
    if name == "SHELL":
        shell(ink, recess, contact, tint)
    elif name in ("WING", "FIN", "SPINE"):
        plate(name, ink, recess, contact, tint)
    return ink, recess, contact, tint


def save_markings():
    """Give painters the intact, transparent UV-aligned ink separations."""
    from hero_materials import SIZE, TEXTURES, region

    layer = Image.new("RGBA", (SIZE, SIZE))
    for name in ("SHELL", "WING", "FIN", "SPINE"):
        x, y, right, bottom = region(name)
        ink, *_ = masks(name, (right-x, bottom-y))
        layer.paste(ink, (x, y))
    TEXTURES.mkdir(exist_ok=True, parents=True)
    layer.save(TEXTURES / "markings.png")


if __name__ == "__main__":
    save_markings()
