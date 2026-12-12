"""
Island 01 (v2) — 10 km sandbox map for real-scale missiles. Spec: docs/specs/terrain-authoring.md §5
Builds `Terrain_Island01` (10 km x 10 km, 10 m grid) in its own collection. After running, the
user can sculpt it by hand; export with export_heightmap.py.

Blender coords: +Z up, +X east, +Y north (game −Z). Run with:
    P = "<repo>/assets-src/blender/"; exec(open(P + "build_terrain_island_01.py").read())
"""
import math

import bpy
from mathutils import Vector, noise

# ---- parameters (mirror docs/specs/terrain-authoring.md) ---------------------------------
HALF = 5000.0            # half extent (m)
CELLS = 1000             # 10 m cells
SEA_FLOOR = -40.0
PAD = dict(x=0.0, y=-2600.0, height=12.0, flat_r=80.0, blend=220.0)   # Blender x/y (game z = −y)
SEED_OFFSET = Vector((137.0, 59.0, 11.0))

# northern range (main peaks), western massif
RANGE = [(-2900.0, 1750.0), (-1900.0, 2250.0), (-900.0, 2050.0), (100.0, 2450.0), (1100.0, 2150.0),
         (2100.0, 2500.0), (2900.0, 1900.0)]
RANGE_PEAK, RANGE_WIDTH = 560.0, 760.0
MASSIF = [(-2700.0, 600.0), (-2200.0, 200.0), (-1700.0, -300.0)]
MASSIF_PEAK, MASSIF_WIDTH = 330.0, 520.0
# river valley from the range to the south-east coast
GORGE = [(300.0, 1500.0), (700.0, 700.0), (1300.0, -200.0), (2000.0, -1100.0), (2700.0, -2100.0),
         (3300.0, -2900.0), (3900.0, -3500.0)]
GORGE_DEPTH, GORGE_WIDTH = 180.0, 130.0
GORGE_FLOOR_SOURCE, GORGE_FLOOR_MOUTH = 40.0, 2.0   # floor falls towards the sea so a river can form
GORGE_FLOOR_V = 6.0                    # floor rises this much from the axis to GORGE_WIDTH (V cross-section)
VALLEY_WIDTH = 420.0                   # broad valley shoulders around the gorge
BAY = (-3300.0, -400.0, 900.0)         # west inlet: centre x, y, radius
COAST_R_OUT = 3900.0
COAST_BAND_SOUTH, COAST_BAND_NORTH = 900.0, 220.0   # beaches (wide) vs cliffs (narrow)
ISLETS = [(3600.0, -3300.0, 350.0, 80.0), (-3500.0, 3350.0, 420.0, 160.0)]   # x, y, radius, height


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def dist_to_polyline(px, py, pts):
    best = 1e9
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        dx, dy = bx - ax, by - ay
        t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
        best = min(best, math.hypot(px - (ax + t * dx), py - (ay + t * dy)))
    return best


def polyline_param(px, py, pts):
    """(distance, t) to the polyline; t in [0, 1] = fraction of its length at the closest point."""
    total = sum(math.hypot(bx - ax, by - ay) for (ax, ay), (bx, by) in zip(pts, pts[1:]))
    best, best_t, run = 1e9, 0.0, 0.0
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        dx, dy = bx - ax, by - ay
        seg = math.hypot(dx, dy)
        t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
        d = math.hypot(px - (ax + t * dx), py - (ay + t * dy))
        if d < best:
            best, best_t = d, (run + t * seg) / total
        run += seg
    return best, best_t


def fbm(x, y, wavelength, octaves=5):
    p = Vector((x / wavelength, y / wavelength, 0.0)) + SEED_OFFSET
    return noise.fractal(p, 0.9, 2.0, octaves)  # roughly −1..1


def ridged(x, y, wavelength, octaves=6):
    p = Vector((x / wavelength, y / wavelength, 0.5)) + SEED_OFFSET
    return noise.ridged_multi_fractal(p, 0.9, 2.1, octaves, 1.0, 2.0)  # roughly 0..2


def height(x, y):
    # --- island mask: wobbly coastline; narrow band in the north = cliffs, wide in the south = beaches
    wobble = fbm(x, y, 1900.0, 4) * 0.14
    # slightly elongated north–south so the launch line crosses the whole island
    r = math.hypot(x * 1.08, y * 0.92) * (1.0 + wobble)
    north = smoothstep(-800.0, 1800.0, y)
    r_out = COAST_R_OUT - 150.0 * north
    r_in = r_out - (COAST_BAND_SOUTH - (COAST_BAND_SOUTH - COAST_BAND_NORTH) * north)
    land = 1.0 - smoothstep(r_in, r_out, r)
    bx, by, br = BAY
    land *= smoothstep(br * 0.5, br, math.hypot(x - bx, y - by) * (1.0 + 0.12 * fbm(x, y, 600.0, 3)))
    for ix, iy, ir, _ in ISLETS:
        land = max(land, 1.0 - smoothstep(ir * 0.55, ir, math.hypot(x - ix, y - iy) * (1.0 + 0.15 * fbm(x, y, 300.0, 3))))

    # --- base: low southern plain rising inland, rolling east hills
    inland = smoothstep(-3000.0, 800.0, y)
    east = smoothstep(600.0, 2200.0, x)
    h = 12.0 + 30.0 * (fbm(x, y, 1500.0) + 0.5) + 60.0 * inland
    h += 45.0 * (1.0 - inland) * max(0.0, fbm(x - 2500.0, y + 900.0, 700.0) + 0.1)   # southern hills
    h += 110.0 * east * max(0.0, fbm(x + 4000.0, y, 900.0) + 0.25)
    h += 6.0 * fbm(x, y, 180.0, 3)                                   # small undulation

    # --- mountains (ridged noise ~0.1..1.9 gives rugged peaks and spurs)
    d_range = dist_to_polyline(x, y, RANGE)
    h += RANGE_PEAK * math.exp(-((d_range / RANGE_WIDTH) ** 2)) * (0.5 + 0.38 * ridged(x, y, 900.0))
    d_massif = dist_to_polyline(x, y, MASSIF)
    h += MASSIF_PEAK * math.exp(-((d_massif / MASSIF_WIDTH) ** 2)) * (0.45 + 0.35 * ridged(x + 3000.0, y, 700.0))

    # --- islet relief
    for ix, iy, ir, ih in ISLETS:
        d = math.hypot(x - ix, y - iy)
        h += ih * math.exp(-((d / (ir * 0.55)) ** 2)) * (0.7 + 0.3 * ridged(x, y, 250.0, 4))

    # --- river valley: broad shoulders + carved gorge whose floor stays above sea level
    d_gorge, t_gorge = polyline_param(x, y, GORGE)
    h -= 0.45 * max(0.0, h - 40.0) * math.exp(-((d_gorge / VALLEY_WIDTH) ** 2))
    carve = GORGE_DEPTH * math.exp(-((d_gorge / GORGE_WIDTH) ** 2))
    floor = GORGE_FLOOR_SOURCE + (GORGE_FLOOR_MOUTH - GORGE_FLOOR_SOURCE) * t_gorge
    floor += GORGE_FLOOR_V * min(1.0, d_gorge / GORGE_WIDTH)
    h = max(h - carve, min(h, floor))

    h = max(h, 3.0)
    h = SEA_FLOOR + (h - SEA_FLOOR) * land

    # --- flat launch plateau
    d_pad = math.hypot(x - PAD["x"], y - PAD["y"])
    w = 1.0 - smoothstep(PAD["flat_r"] + 10.0, PAD["flat_r"] + 10.0 + PAD["blend"], d_pad)
    return h * (1.0 - w) + PAD["height"] * w


def build():
    for ob in [o for o in bpy.data.objects if o.name.startswith("Terrain_Island01")]:
        bpy.data.objects.remove(ob, do_unlink=True)
    coll = bpy.data.collections.get("Terrain") or bpy.data.collections.new("Terrain")
    if coll.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(coll)

    n = CELLS + 1
    step = 2 * HALF / CELLS
    verts = []
    for j in range(n):                       # rows north → south (Blender +y → −y) = game z ascending
        y = HALF - j * step
        for i in range(n):
            x = -HALF + i * step
            verts.append((x, y, height(x, y)))
    faces = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i)
             for j in range(CELLS) for i in range(CELLS)]

    mesh = bpy.data.meshes.new("Terrain_Island01")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    ob = bpy.data.objects.new("Terrain_Island01", mesh)
    coll.objects.link(ob)
    for k, v in dict(halfExtentM=HALF, cellsPerSide=CELLS, seaLevelM=0.0, seaFloorM=SEA_FLOOR,
                     padX=PAD["x"], padY=PAD["y"], padHeightM=PAD["height"], padFlatRadiusM=PAD["flat_r"]).items():
        ob[k] = v                            # exporter reads these
    ob.data.polygons.foreach_set("use_smooth", [True] * len(ob.data.polygons))
    _preview_material(ob)
    _sea_plane(coll)
    return ob


def _preview_material(ob):
    """Height/slope-coloured preview so the island reads in Blender. Game shading is done in code."""
    mat = bpy.data.materials.get("TerrainPreview") or bpy.data.materials.new("TerrainPreview")
    mat.use_nodes = True
    nt = mat.node_tree
    for nd in list(nt.nodes):
        if nd.type not in ("OUTPUT_MATERIAL", "BSDF_PRINCIPLED"):
            nt.nodes.remove(nd)
    bsdf = next(nd for nd in nt.nodes if nd.type == "BSDF_PRINCIPLED")
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    mapr = nt.nodes.new("ShaderNodeMapRange")
    mapr.inputs[1].default_value = -5.0
    mapr.inputs[2].default_value = 750.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    els = ramp.color_ramp.elements
    els[0].position, els[0].color = 0.0, (0.78, 0.70, 0.45, 1)
    els[1].position, els[1].color = 1.0, (0.95, 0.96, 0.98, 1)
    for pos, col in ((0.06, (0.33, 0.50, 0.22, 1)), (0.45, (0.30, 0.42, 0.20, 1)),
                     (0.62, (0.45, 0.41, 0.36, 1)), (0.82, (0.55, 0.52, 0.48, 1))):
        e = els.new(pos)
        e.color = col
    nt.links.new(geo.outputs["Position"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], mapr.inputs[0])
    nt.links.new(mapr.outputs[0], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.95
    ob.data.materials.clear()
    ob.data.materials.append(mat)


def _sea_plane(coll):
    old = bpy.data.objects.get("Sea_Preview")
    if old:
        bpy.data.objects.remove(old, do_unlink=True)
    me = bpy.data.meshes.new("Sea_Preview")
    s = HALF * 1.6
    me.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
    sea = bpy.data.objects.new("Sea_Preview", me)
    mat = bpy.data.materials.get("SeaPreview") or bpy.data.materials.new("SeaPreview")
    mat.use_nodes = True
    bsdf = next(nd for nd in mat.node_tree.nodes if nd.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (0.08, 0.32, 0.5, 1)
    bsdf.inputs["Roughness"].default_value = 0.15
    me.materials.append(mat)
    sea.hide_select = True                   # preview only: not exported, not sculpted
    coll.objects.link(sea)


if not globals().get("TERRAIN_NO_BUILD"):
    terrain = build()
    print("built", terrain.name, len(terrain.data.vertices), "verts")
