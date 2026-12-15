"""Rebuild original WX-17 atlas with Python, Pillow and NumPy. Run outside Blender."""

import math
from random import Random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from hero_markings import masks, save_markings
from hero_materials import GUTTER, SIZE, TEXTURES, TILES, region

# Display RGB, perceptual roughness, metallic. The paler substrate occasionally
# visible through chipped paint is masked separately from the finish itself.
FINISH = {
    "PAINT": ((162, 175, 157), .373, 0),
    "BONE": ((206, 204, 187), .395, 0),
    "GREEN": ((70, 86, 72), .424, 0),
    "GRAPHITE": ((45, 51, 54), .39, 0),
    "SHADOW": ((23, 26, 28), .73, 0),
    "AMBER": ((232, 149, 53), .38, 0),
    "STEEL": ((175, 178, 175), .375, .925),
    "BRONZE": ((170, 135, 101), .41, .9),
}
COATING = {"SHELL": "PAINT", "FIN": "GREEN", "WING": "PAINT", "SPINE": "GRAPHITE"}


def unit(image, blur=0):
    if blur:
        image = image.filter(ImageFilter.GaussianBlur(blur))
    return np.asarray(image, dtype=np.float32) / 255


def byte(value):
    return np.clip(value + .5, 0, 255).astype("uint8")


def sample_field(rng, size, x, y=None):
    """Periodic brush field with two extra samples on all sides for cubic interpolation."""
    w, h = size
    if x == 1 and not y:
        return rng.standard_normal((h, w), dtype=np.float32)
    nx, ny = max(3, round(w/x)), max(3, round(h/(y or x)))
    lattice = rng.standard_normal((ny, nx), dtype=np.float32)
    field = Image.fromarray(np.pad(lattice, 2, mode="wrap"))
    enlarged = field.resize(size, Image.Resampling.BICUBIC, box=(2, 2, nx+2, ny+2))
    return np.asarray(enlarged)


def hairlines(size, seed):
    """Sparse groups of short scuffs, with broken edges and varying pressure."""
    rng = Random(seed)
    w, h = size
    marks = Image.new("L", size)
    draw = ImageDraw.Draw(marks)
    for _ in range(1 + w*h//14000):
        x, y = rng.randint(26, w-26), rng.randint(26, h-26)
        angle = rng.gauss(0, .72)
        for _ in range(rng.randint(1, 5)):
            start = x + rng.randint(-12, 12), y + rng.randint(-9, 9)
            a = angle + rng.uniform(-.18, .18)
            length = min(rng.expovariate(1/17) + 3, 91, x-8, w-x-8, y-8, h-y-8)
            dx, dy = math.cos(a)*length, math.sin(a)*length
            mid = start[0] + dx*.55, start[1] + dy*.55 + rng.uniform(-1.5, 1.5)
            draw.line((start, mid, (start[0] + dx, start[1] + dy)), rng.randint(50, 208), 1)
    return unit(marks, .36)


def tangent(height):
    # Image rows point down. A rising height towards the bottom of a PNG
    # therefore produces positive tangent Y on the glTF normal map.
    x = .5 * (np.roll(height, 1, axis=1) - np.roll(height, -1, axis=1))
    y = .5 * (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0))
    z = 127.5 / np.sqrt(1 + x*x + y*y)
    return np.dstack((byte(127.5 + x*z), byte(127.5 + y*z), byte(127.5 + z)))


def fracture(recess, contact, mid, fine, grain):
    # Dings break through most often right at the lip. Darkness and flaking
    # taper separately to avoid drawing a uniform outline around every panel.
    inner = unit(recess, .55)
    rim = np.clip(2.4 * unit(recess, 2.4) - inner, 0, 1)
    # Abrasion follows the exposed side of each seam. Concealed surfaces
    # under broad plates collect dust but never receive a blanket of chips.
    lip = np.clip(3 * (unit(contact, 4.8) - unit(contact, 1)), 0, 1)
    edge = np.maximum(rim, lip)
    patches = .63 * mid + .62 * fine + .38 * grain
    return np.clip((patches + 2.05 * edge - 2.43) * 2.3, 0, 1) * np.minimum(1, edge * 4)


def layer(name, seed):
    left, top, right, bottom = region(name)
    size = right-left, bottom-top
    substrate, rough, metal = FINISH[COATING.get(name, name)]
    ink, recess, contact, tint = masks(name, size)
    rng = np.random.default_rng(seed)
    large = sample_field(rng, size, 150, 85)
    mid = sample_field(rng, size, 28, 19)
    fine = sample_field(rng, size, 4)
    grain = sample_field(rng, size, 1)
    scratch = hairlines(size, seed) * np.clip(.85 + .2 * grain, 0, 1)
    brush = sample_field(rng, size, 39, 1.5) if metal else 0
    chipped = fracture(recess, contact, mid, fine, grain)
    stamped = unit(ink.getchannel("A"))
    # Print losses cluster along the ink boundary and follow short abrasions.
    nib = np.maximum(0, stamped - unit(ink.getchannel("A"), 3.2))
    flake = np.clip(.4*mid + .83*fine + .24*grain + 2.2*nib - 2.11, 0, .86)
    scratch *= .40 + np.minimum(.60, unit(recess, 6) + unit(contact, 8))
    printed = stamped * (1 - np.maximum(flake, scratch*.8))
    cut = unit(recess, .55)
    joint = unit(contact, 3.5)
    cavity = np.minimum(1, 1.65*unit(recess, 3.7) + unit(contact, 9.5))
    dust = cavity * np.clip(.74 + .43*mid + .15*fine + .09*grain, 0, 2.5)

    # Low waviness controls moving highlights, much finer orange peel gives the
    # coating bite. The exposed swatches have a drawn, directional satin finish.
    height = (.094 * mid + .022 * fine + .016 * grain + .034 * brush
              - 1.02 * cut - .63 * unit(recess, 1.7) + .068 * printed
              - .28 * chipped - .24 * scratch - .22 * joint)
    normal = tangent(height)
    del height
    micro = 1.7 * fine + 2 * grain + 3.5 * brush
    # Reserve broad variation on painted surfaces for the reflection lobe.
    # The pigment remains dense and even under flat or overcast light.
    if metal:
        patina = 3.6 * large + 2.2 * mid + micro
    else:
        patina = 1.35 * large + 1.07 * mid + .58 * micro
    undercoat = (255 * unit(tint) - 128) * (1 - printed)
    patina += 20*scratch - 22*dust - 50*cut - 12*joint + undercoat
    base = np.empty((*grain.shape, 3), dtype=np.uint8)
    # Use the supersampled coverage once. A second blur here softens the stencil.
    for i, pigment in enumerate(substrate):
        dye = np.asarray(ink.getchannel(i))
        value = pigment + printed * (dye.astype(np.float32) - pigment) + patina
        wear = (121, 123, 114)[i] + 23*grain
        base[:, :, i] = byte(value*(1-chipped) + wear*chipped)

    ao = 255 - 139*cut - 94*cavity - 56*joint - 16*chipped
    # Directional wipe marks catch moving light. Ink has a flatter response
    # than enamel, keeping the lettering dark under a grazing specular highlight.
    wipe = sample_field(rng, size, 79, 6) if not metal else 0
    sheen = rough + .045*large + .022*mid + .019*fine + .017*grain + .037*brush + .018*wipe
    sheen += printed * (.49 - sheen + .017*mid + .013*grain)
    sheen += .14*dust + .11*joint + .17*cut - .19*scratch
    roughness = np.clip(sheen, .21, .96)
    exposed = np.maximum(chipped*.86, metal*(1-printed))
    orm = np.dstack((byte(ao), byte(255*roughness), byte(255*exposed)))
    detail = np.dstack((byte(255*stamped), byte(255*np.maximum(cut, joint)),
                        byte(255*np.maximum(chipped, scratch)), byte(128 + 10*micro)))
    return base, normal, orm, detail


def main():
    TEXTURES.mkdir(exist_ok=True, parents=True)
    save_markings()
    names = ("base-color", "normal", "orm", "detail")
    atlases = [Image.new("RGBA" if name == "detail" else "RGB", (SIZE, SIZE)) for name in names]
    for index, (name, (x, y, _, _)) in enumerate(TILES.items()):
        print(f"Painting {name.lower()}", flush=True)
        for image, tile in zip(atlases, layer(name, 77217 + index)):
            # Closures on the body and small fittings repeat through the
            # gutter. The open illustrated panels extend their edge texels.
            mode = "edge" if name in ("FIN", "WING", "SPINE") else "wrap"
            pixels = np.pad(tile, ((GUTTER, GUTTER), (GUTTER, GUTTER), (0, 0)), mode=mode)
            image.paste(Image.fromarray(pixels), (x, y))
    for name, image in zip(names, atlases):
        image.save(TEXTURES / (name + ".png"), compress_level=4)
        print(f"Wrote {name}", flush=True)


if __name__ == "__main__":
    main()
