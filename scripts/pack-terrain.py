"""Build compact release WebPs from the existing local highland atlases."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DIR = Path("textures/terrain/highlands")
OUT = ROOT / "assets/runtime/medium" / DIR
OUT.mkdir(parents=True, exist_ok=True)


def pack(name, cols, side):
    with Image.open(ROOT / "public/assets" / DIR / name) as image:
        assert image.size == (cols * side, 2 * side)
        half = side // 2
        atlas = Image.new("RGB", (cols * half, 2 * half))
        for col in range(cols):
            for row in range(2):
                x, y = col * side, row * side
                plane = image.crop((x, y, x + side, y + side))
                scaled = plane.resize((half, half), Image.Resampling.LANCZOS)
                atlas.paste(scaled, (x // 2, y // 2))
        atlas.save(OUT / name, quality=86, method=5)


for index in range(10):
    pack(f"stratum-{index}.webp", 3, 1024)
pack("cirques.webp", 2, 1536)
