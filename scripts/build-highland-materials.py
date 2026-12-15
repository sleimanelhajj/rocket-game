"""Build the terrain texture arrays from Poly Haven CC0 sources. Python 3, Pillow, NumPy, requests."""
import hashlib
import concurrent.futures
from pathlib import Path
import time

import numpy as np
from PIL import Image
import requests

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets-src/textures/highlands"
OUT = ROOT / "public/assets/textures/terrain/highlands"
SOURCE.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)
SETS = dict(grass_ground=4, sparse_grass=2, forest_leaves_03=2, farm_soil=1,
            river_small_rocks=1, rock_face=2, mossy_rock=1, snow_02=1,
            aerial_grass_rock=1, aerial_rocks_02=1)
HEADERS = {"User-Agent": "HighlandTerrainArt/1.0 (manual local CC0 texture preparation)"}

def request(url):
    for wait in [1, 3, 8]:
        try:
            r = requests.get(url, timeout=75, headers=HEADERS)
            r.raise_for_status()
            return r
        except requests.RequestException as exc:
            print(exc, flush=True)
            time.sleep(wait)
    raise RuntimeError(url)

def acquire(name):
    files = request("https://api.polyhaven.com/files/" + name).json()
    maps = {}
    urls = []
    for label in ["Diffuse", "nor_gl", "arm", "Displacement"]:
        size = SETS[name] if label == "Diffuse" or (name in ("sparse_grass","forest_leaves_03") and label == "nor_gl") else 1
        info = files[label][str(size)+"k"]["jpg"]
        url = info["url"]
        dst = SOURCE / url.split("/")[-1]
        if (SOURCE.parent / dst.name).is_file():
            dst = SOURCE.parent / dst.name
        if not dst.is_file():
            data = request(url).content
            assert hashlib.md5(data).hexdigest() == info["md5"], url
            dst.write_bytes(data)
        assert hashlib.md5(dst.read_bytes()).hexdigest() == info["md5"], url
        urls.append(hashlib.sha256(dst.read_bytes()).hexdigest() + "  " + url)
        maps[label] = dst
        print(dst.name, flush=True)
    return name, maps, urls

# Target linear RGB reflectances at a normal viewing angle, calibrated before
# directional lighting. Retain local hue, occlusion and brightness changes.
PALETTE = {
    "grass_ground": (.097,.151,.039),
    "sparse_grass": (.168,.144,.048),
    "forest_leaves_03": (.078,.049,.021),
    "farm_soil": (.118,.072,.039),
    "river_small_rocks": (.174,.151,.119),
    "rock_face": (.243,.239,.214),
    "mossy_rock": (.094,.111,.049),
    "snow_02": (.66,.71,.79),
    "aerial_grass_rock": (.106,.128,.051),
    "aerial_rocks_02": (.196,.186,.159),
}

def build(name, paths):
    def resample(label, mode="RGB"):
        with Image.open(paths[label]) as img:
            return np.asarray(img.convert(mode).resize((1024,1024), Image.Resampling.LANCZOS))[::-1]
    color = resample("Diffuse") / 255.
    linear = np.where(color < .04045, color/12.92, ((color+.055)/1.055)**2.4)
    adjust = np.array(PALETTE[name]) / linear.mean((0,1))
    # Joint luminance preserves grass shade variation without over-amplifying
    # the blue channel of naturally yellow scans.
    luma = linear @ np.array([.28,.63,.09])
    grey = (luma / luma.mean())[:,:,None] * np.array(PALETTE[name])
    rgb = np.clip(.7 * linear*adjust + .3 * grey, 0, 1)
    srgb = np.where(rgb<.0031308, rgb*12.92, 1.055*rgb**(1/2.4)-.055)
    normal = resample("nor_gl")
    arm = resample("arm")
    height = resample("Displacement","L")
    lo,hi = np.percentile(height, [2,98])
    height = np.clip(.08+.84*((height-lo)/max(1,hi-lo)),0,1)
    return [Image.fromarray(chan) for chan in (
        np.rint(srgb*255).astype('u1'), arm[:,:,1], normal[:,:,0],
        normal[:,:,1], arm[:,:,0], np.rint(height*255).astype('u1')
    )]

def pack(sources):
    starter = Image.new("RGB", (3*128,2*128*len(SETS)))
    for i, (name, paths, _) in enumerate(sources):
        atlas = Image.new("RGB",(3072,2048))
        for channel,pane in enumerate(build(name,paths)):
            u,v = channel%3,channel//3
            atlas.paste(pane,(u*1024,v*1024))
            starter.paste(pane.resize((128,128),Image.Resampling.LANCZOS),(u*128,(i*2+v)*128))
        atlas.save(OUT/f"stratum-{i}.webp",quality=92,method=4)
        print(name,flush=True)
    starter.save(OUT/"starter.webp",quality=90,method=4)
if __name__ == "__main__":
    lock = SOURCE / "sources.sha256"
    if lock.exists():
        # Rebuild offline using the pinned scans. Only missing scans need a download.
        sources = []
        lines = iter(lock.read_text().splitlines())
        for name in SETS:
            paths = {}
            for label in ["Diffuse", "nor_gl", "arm", "Displacement"]:
                sha, url = next(lines).split()
                dst = SOURCE / url.split("/")[-1]
                if (SOURCE.parent / dst.name).is_file():
                    dst = SOURCE.parent / dst.name
                if not dst.exists():
                    data = request(url).content
                    assert hashlib.sha256(data).hexdigest()==sha
                    dst.write_bytes(data)
                assert hashlib.sha256(dst.read_bytes()).hexdigest()==sha
                paths[label] = dst
            sources.append((name,paths,None))
    else:
        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
            sources = list(pool.map(acquire, SETS))
        lock.write_text("".join(line+"\n" for _, _, urls in sources for line in urls))
    pack(sources)
