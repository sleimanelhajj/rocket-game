"""
Low-poly modelling kit shared by the Missile Launcher asset scripts (run inside Blender 5.x).

Every part is built into a bmesh; each face carries a palette index (int face layer "pal").
`finalize()` turns it into a flat-shaded mesh object whose UVs all point at the centre of that
palette cell in the shared 64x64 swatch texture, so every model uses ONE material ("palette").

Blender axes: +Z up, nose / forward toward -Y  ->  glTF export gives +Y up, forward +Z.
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

# ---- palette (sRGB hex), 4x4 grid of 16 px cells --------------------------------------------
PALETTE = [
    0xE8E6DF,  # 0  OFF_WHITE   missile skin
    0xB9BCBF,  # 1  LIGHT_GREY
    0x4A4F55,  # 2  GUNMETAL
    0x1C1D1F,  # 3  BLACK
    0xC8372D,  # 4  RED         control fins
    0xE0B43A,  # 5  YELLOW      warhead band
    0x5B6339,  # 6  OLIVE       launcher body
    0x3E4428,  # 7  OLIVE_DARK
    0xA99A6B,  # 8  SAND
    0x7D848A,  # 9  STEEL       rails
    0x2A2A2A,  # 10 RUBBER      tyres
    0x2D4A5A,  # 11 GLASS       seeker window / cab glass
    0xD9722B,  # 12 ORANGE
    0x8A8550,  # 13 KHAKI
    0xF5F5F2,  # 14 WHITE
    0x7C2420,  # 15 DARK_RED
]
OFF_WHITE, LIGHT_GREY, GUNMETAL, BLACK, RED, YELLOW, OLIVE, OLIVE_DARK = range(8)
SAND, STEEL, RUBBER, GLASS, ORANGE, KHAKI, WHITE, DARK_RED = range(8, 16)

CELL_PX = 16
GRID = 4
IMG_PX = CELL_PX * GRID


def clear_scene():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.cameras, bpy.data.lights):
        for block in list(coll):
            if block.users == 0:
                coll.remove(block)


def palette_material():
    mat = bpy.data.materials.get("palette")
    if mat:
        return mat
    img = bpy.data.images.get("palette")
    if img is None:
        img = bpy.data.images.new("palette", IMG_PX, IMG_PX, alpha=False)
        px = [0.0] * (IMG_PX * IMG_PX * 4)
        for i, hexc in enumerate(PALETTE):
            cx, cy = i % GRID, i // GRID
            srgb = [((hexc >> s) & 0xFF) / 255.0 for s in (16, 8, 0)]
            # image pixels are stored linear for float-less byte images? -> bytes are sRGB, write as-is
            for y in range(cy * CELL_PX, (cy + 1) * CELL_PX):
                for x in range(cx * CELL_PX, (cx + 1) * CELL_PX):
                    o = (y * IMG_PX + x) * 4
                    px[o:o + 4] = [srgb[0], srgb[1], srgb[2], 1.0]
        img.pixels[:] = px
        img.pack()
    mat = bpy.data.materials.new("palette")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.65
    bsdf.inputs["Metallic"].default_value = 0.0
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.interpolation = "Closest"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def cell_uv(index):
    cx, cy = index % GRID, index // GRID
    return ((cx + 0.5) / GRID, (cy + 0.5) / GRID)


# ---- bmesh helpers ---------------------------------------------------------------------------
def new_bm():
    bm = bmesh.new()
    bm.faces.layers.int.new("pal")
    return bm


def _face(bm, verts, pal):
    f = bm.faces.new(verts)
    f[bm.faces.layers.int["pal"]] = pal
    return f


def lathe(bm, profile, segments=16, axis_matrix=Matrix(), cap_start=True, cap_end=True, phase=0.0):
    """Revolve `profile` [(radius, axial, pal), ...] around the local Y axis.
    pal of point i colours the band between point i and i+1. Radius 0 collapses to one vertex."""
    rings = []
    for r, y, _ in profile:
        if r <= 1e-6:
            rings.append([bm.verts.new(axis_matrix @ Vector((0, y, 0)))])
        else:
            ring = []
            for k in range(segments):
                a = phase + 2 * math.pi * k / segments
                ring.append(bm.verts.new(axis_matrix @ Vector((r * math.cos(a), y, r * math.sin(a)))))
            rings.append(ring)
    for i in range(len(rings) - 1):
        a, b, pal = rings[i], rings[i + 1], profile[i][2]
        if len(a) == 1 and len(b) == 1:
            continue
        for k in range(segments):
            k2 = (k + 1) % segments
            if len(a) == 1:
                _face(bm, [a[0], b[k2], b[k]], pal)
            elif len(b) == 1:
                _face(bm, [a[k], a[k2], b[0]], pal)
            else:
                _face(bm, [a[k], a[k2], b[k2], b[k]], pal)
    if cap_start and len(rings[0]) > 1:
        _face(bm, list(reversed(rings[0])), profile[0][2])
    if cap_end and len(rings[-1]) > 1:
        _face(bm, rings[-1], profile[-1][2])
    return rings


def loft(bm, sections, pal, cap=True):
    """Connect equal-length vertex loops (lists of Vector) with quads; optional n-gon caps."""
    loops = [[bm.verts.new(v) for v in s] for s in sections]
    n = len(loops[0])
    for i in range(len(loops) - 1):
        a, b = loops[i], loops[i + 1]
        for k in range(n):
            k2 = (k + 1) % n
            _face(bm, [a[k], a[k2], b[k2], b[k]], pal)
    if cap:
        _face(bm, list(reversed(loops[0])), pal)
        _face(bm, loops[-1], pal)
    return loops


def fin_sections(root_le, root_te, tip_le, tip_te, r_root, r_tip, t_root, t_tip, angle_rad, le_frac=0.18, te_frac=0.12):
    """Hexagonal-section fin (sharp leading/trailing edges) in the plane at `angle_rad` around +Y.
    Axial coords along Y (forward = -Y, so leading edge has the SMALLER y)."""
    radial = Vector((math.cos(angle_rad), 0, math.sin(angle_rad)))
    normal = Vector((-math.sin(angle_rad), 0, math.cos(angle_rad)))

    def section(le, te, r, t):
        c = te - le
        pts = [
            (le, 0.0),
            (le + c * le_frac, t / 2),
            (te - c * te_frac, t / 2),
            (te, 0.0),
            (te - c * te_frac, -t / 2),
            (le + c * le_frac, -t / 2),
        ]
        return [radial * r + Vector((0, y, 0)) + normal * off for y, off in pts]

    return [section(root_le, root_te, r_root, t_root), section(tip_le, tip_te, r_tip, t_tip)]


def box(bm, center, size, pal, matrix=Matrix(), taper_top=None):
    """Axis-aligned box (optionally with a scaled top face: taper_top=(sx, sy))."""
    cx, cy, cz = center
    hx, hy, hz = (s / 2 for s in size)
    tx, ty = taper_top or (1.0, 1.0)
    pts = [
        (-hx, -hy, -hz), (hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz),
        (-hx * tx, -hy * ty, hz), (hx * tx, -hy * ty, hz), (hx * tx, hy * ty, hz), (-hx * tx, hy * ty, hz),
    ]
    v = [bm.verts.new(matrix @ Vector((cx + x, cy + y, cz + z))) for x, y, z in pts]
    for idx in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        _face(bm, [v[i] for i in idx], pal)
    return v


def prism(bm, outline_xz, y0, y1, pal, matrix=Matrix()):
    """Extrude a 2D outline [(x, z), ...] (counter-clockwise seen from -Y) along Y from y0 to y1."""
    a = [Vector((x, y0, z)) for x, z in outline_xz]
    b = [Vector((x, y1, z)) for x, z in outline_xz]
    return loft(bm, [[matrix @ p for p in a], [matrix @ p for p in b]], pal)


def cylinder_x(bm, center, radius, width, pal, segments=12, hub=None):
    """Wheel-like cylinder along X. hub=(radius, pal) adds a recessed hub ring on both faces."""
    m = Matrix.Translation(Vector(center)) @ Matrix.Rotation(math.radians(90), 4, "Z")
    h = width / 2
    if hub:
        hr, hpal = hub
        # pal of point i colours the band to point i+1: hub discs use hpal, tyre faces use pal
        prof = [(0, -h + 0.02, hpal), (hr, -h + 0.02, pal), (hr, -h, pal), (radius, -h, pal),
                (radius, h, pal), (hr, h, pal), (hr, h - 0.02, hpal), (0, h - 0.02, hpal)]
    else:
        prof = [(0, -h, pal), (radius, -h, pal), (radius, h, pal), (0, h, pal)]
    return lathe(bm, prof, segments, m)


def cyl_between(bm, p0, p1, radius, pal, segments=8, radius1=None):
    """Capped cylinder (or frustum if radius1) from point p0 to p1."""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    rot = Vector((0, 1, 0)).rotation_difference(d.normalized()).to_matrix().to_4x4()
    m = Matrix.Translation(p0) @ rot
    r1 = radius if radius1 is None else radius1
    return lathe(bm, [(radius, 0.0, pal), (r1, d.length, pal)], segments, m)


def finalize(bm, name, parent=None, collection=None):
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    pal_layer = bm.faces.layers.int["pal"]
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        u, v = cell_uv(f[pal_layer])
        for loop in f.loops:
            loop[uv].uv = (u, v)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = False
    me.materials.append(palette_material())
    ob = bpy.data.objects.new(name, me)
    (collection or bpy.context.scene.collection).objects.link(ob)
    if parent:
        ob.parent = parent
    return ob


def empty(name, location, parent=None, collection=None, size=0.1, display="ARROWS"):
    ob = bpy.data.objects.new(name, None)
    ob.empty_display_type = display
    ob.empty_display_size = size
    ob.location = location
    (collection or bpy.context.scene.collection).objects.link(ob)
    if parent:
        ob.parent = parent
    return ob


def tri_count(objs):
    n = 0
    for ob in objs:
        if ob.type == "MESH":
            n += sum(len(p.vertices) - 2 for p in ob.data.polygons)
    return n
