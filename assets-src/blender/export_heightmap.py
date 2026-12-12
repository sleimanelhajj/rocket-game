"""
Export `Terrain_Island01` as the game height map. Spec: docs/specs/terrain-authoring.md §2–4
Ray-casts straight down at every grid point, so hand-sculpted edits (any topology) export correctly.
Writes the un-eroded BASE assets-src/terrain/island-01.base.json + .u16 and saves assets-src/island-01.blend.
Then run `npm run terrain:erode` to produce the shipped public/assets/terrain files (terrain-erosion.md §2).
    P = "<repo>/assets-src/blender/"; exec(open(P + "export_heightmap.py").read())
"""
import json
import os
import struct

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

REPO = os.path.normpath(os.path.join(P, "..", ".."))
OUT = os.path.join(REPO, "assets-src", "terrain")
RAY_START_Z = 2000.0
U16_MAX = 65535


def export(name="Terrain_Island01", asset="island-01"):
    ob = bpy.data.objects[name]
    half = float(ob["halfExtentM"])
    cells = int(ob["cellsPerSide"])
    sea_floor = float(ob["seaFloorM"])
    n = cells + 1
    step = 2 * half / cells

    depsgraph = bpy.context.evaluated_depsgraph_get()
    bvh = BVHTree.FromObject(ob, depsgraph)          # includes modifiers / sculpt
    mw = ob.matrix_world
    inv = mw.inverted()
    down_local = (inv.to_3x3() @ Vector((0, 0, -1))).normalized()

    heights, misses = [], 0
    for j in range(n):                                # game z = −H + j·c  →  Blender y = −z
        y = half - j * step
        for i in range(n):
            x = -half + i * step
            hit, _, _, _ = bvh.ray_cast(inv @ Vector((x, y, RAY_START_Z)), down_local)
            if hit is None:
                misses += 1
                heights.append(sea_floor)
            else:
                heights.append((mw @ hit).z)

    lo, hi = min(heights), max(heights)
    meta = {
        "format": "u16le",
        "version": 1,
        "verticesPerSide": n,
        "halfExtentM": half,
        "minHeightM": round(lo, 3),
        "maxHeightM": round(hi, 3),
        "seaLevelM": float(ob["seaLevelM"]),
        "launchPad": {
            "x": float(ob["padX"]),
            "z": -float(ob["padY"]),
            "heightM": float(ob["padHeightM"]),
            "flatRadiusM": float(ob["padFlatRadiusM"]),
        },
    }
    rng = meta["maxHeightM"] - meta["minHeightM"]
    data = struct.pack(
        "<%dH" % len(heights),
        *[max(0, min(U16_MAX, round((h - meta["minHeightM"]) / rng * U16_MAX))) for h in heights],
    )
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, asset + ".base.json"), "w") as f:
        json.dump(meta, f, indent=2)
    with open(os.path.join(OUT, asset + ".base.u16"), "wb") as f:
        f.write(data)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(REPO, "assets-src", asset + ".blend"))
    print("exported %s: %d samples, %.1f..%.1f m, %d ray misses, %d bytes" % (asset, len(heights), lo, hi, misses, len(data)))


export()
