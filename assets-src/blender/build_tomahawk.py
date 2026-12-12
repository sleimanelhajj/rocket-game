"""
Tomahawk-class cruise missile at real scale (public figures: length 5.56 m without booster, 6.25 m with,
body diameter 0.52 m, wingspan 2.67 m). Spec: docs/specs/missile-tomahawk.md.

Run inside Blender 5.x after lowpoly_kit.py (for new_bm / lathe / _face helpers):
    exec(open(KIT).read()); exec(open(THIS).read())

Builds into its own scene "Tomahawk" + collection "tomahawk" (never touches other scenes).
Blender axes: +Z up, nose toward -Y. glTF export → +Y up, nose toward +Z.
Origin = centre of the airframe (without booster). Smooth-shaded PBR materials (not the palette kit look).
Parts (separate meshes so upgrades / staging can swap them):
    nose, body, tailcone, nozzle, wings, fins, intake, booster, socket_exhaust, socket_booster
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

# ---------------------------------------------------------------------------------------------- dimensions
L = 5.56            # airframe length (m)
R = 0.26            # body radius (0.52 m diameter)
HALF = L / 2        # nose tip at y = -HALF, engine exit at y = +HALF
SEG = 28            # radial segments
NOSE_LEN = 0.78
BODY_START = -HALF + NOSE_LEN
TAIL_START = 1.86   # tail cone begins
NOZZLE_R = 0.15
WING_SPAN = 2.67    # tip to tip
WING_ROOT_CHORD = 0.36
WING_TIP_CHORD = 0.27
WING_LE_Y = -0.42   # leading edge at the root
WING_Z = -0.11      # low wing (stowed in the belly before deployment)
WING_T = 0.028
FIN_ROOT_LE, FIN_ROOT_TE = 2.02, 2.56
FIN_TIP_LE, FIN_TIP_TE = 2.36, 2.62
FIN_SPAN = 0.36     # from body surface
BOOSTER_LEN = 0.69  # Mk 135-class solid booster (6.25 - 5.56)
SOCKET_GAP = 0.04

# ---------------------------------------------------------------------------------------------- materials
MATS = [
    # name,            sRGB base,  roughness, metallic
    ("tlam_paint",     0xB5B8BA,  0.42,      0.0),   # 0 light grey airframe
    ("tlam_seam",      0x55595D,  0.55,      0.2),   # 1 panel joints
    ("tlam_dark",      0x2E3134,  0.5,       0.1),   # 2 nose cap / walkway / markings
    ("tlam_metal",     0x3A3836,  0.38,      1.0),   # 3 hot-section metal / nozzle
    ("tlam_intake",    0x0E0F10,  0.8,       0.0),   # 4 intake interior
    ("tlam_booster",   0x4B4F53,  0.55,      0.1),   # 5 booster case
    ("tlam_band",      0xC9A227,  0.5,       0.0),   # 6 yellow warhead band (live round marking)
]
PAINT, SEAM, DARK, METAL, INTAKE, BOOSTER, BAND = range(len(MATS))


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def make_material(name, hexc, rough, metal):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    rgb = [srgb_to_linear(((hexc >> s) & 0xFF) / 255.0) for s in (16, 8, 0)]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return mat


MATERIALS = [make_material(*m) for m in MATS]

# ---------------------------------------------------------------------------------------------- scene + collection
scene = bpy.data.scenes.get("Tomahawk") or bpy.data.scenes.new("Tomahawk")
coll = bpy.data.collections.get("tomahawk") or bpy.data.collections.new("tomahawk")
if coll.name not in scene.collection.children:
    scene.collection.children.link(coll)
for ob in list(coll.objects):
    bpy.data.objects.remove(ob, do_unlink=True)


def finalize_pbr(bm, name, parent, smooth=True, sharp_angle_deg=35.0):
    """bmesh (with 'pal' face layer = material index) -> object with PBR material slots."""
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    pal = bm.faces.layers.int["pal"]
    used = sorted({f[pal] for f in bm.faces})
    slot = {m: i for i, m in enumerate(used)}
    for f in bm.faces:
        f.material_index = slot[f[pal]]
        f.smooth = smooth
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in used:
        me.materials.append(MATERIALS[m])
    if smooth and hasattr(me, "set_sharp_from_angle"):
        me.set_sharp_from_angle(angle=math.radians(sharp_angle_deg))
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    ob.parent = parent
    return ob


def socket(name, y, parent):
    ob = bpy.data.objects.new(name, None)
    ob.empty_display_type = "SINGLE_ARROW"
    ob.empty_display_size = 0.3
    ob.location = (0, y, 0)
    ob.rotation_euler = (math.radians(-90), 0, 0)  # arrow points +Y (exhaust direction)
    coll.objects.link(ob)
    ob.parent = parent
    return ob


root = bpy.data.objects.new("tomahawk", None)
root.empty_display_type = "PLAIN_AXES"
root.empty_display_size = 0.5
coll.objects.link(root)

# ---------------------------------------------------------------------------------------------- nose (blunt ogive)
def nose_r(x):  # x = distance from tip, 0..NOSE_LEN; tangent ogive blended with a blunt tip
    rho = (R * R + NOSE_LEN * NOSE_LEN) / (2 * R)
    ogive = math.sqrt(max(0.0, rho * rho - (NOSE_LEN - x) ** 2)) + R - rho
    blunt = 0.055 * math.sqrt(min(1.0, x / 0.03))
    return max(ogive, blunt if x < 0.06 else 0.0)


bm = new_bm()
xs = [0.0, 0.004, 0.012, 0.03, 0.06, 0.11, 0.18, 0.27, 0.38, 0.5, 0.63, NOSE_LEN]
prof = [(nose_r(x) if x > 0 else 0.0, -HALF + x, DARK if x < 0.06 else PAINT) for x in reversed(xs)]
lathe(bm, prof, SEG, cap_start=False, cap_end=False)
nose = finalize_pbr(bm, "nose", root)

# ---------------------------------------------------------------------------------------------- body with seams + band
SEAMS = [BODY_START + 0.004, -1.30, -0.62, 0.42, 1.12, TAIL_START - 0.004]
BAND_Y = (-1.95, -1.83)  # warhead section marking
bm = new_bm()
pts = [BODY_START]
for s in SEAMS[1:-1]:
    pts += [s - 0.006, s + 0.006]
pts += [BAND_Y[0], BAND_Y[1], TAIL_START]
pts = sorted(set(pts))
prof = []
for i, y in enumerate(pts[:-1]):
    nxt = pts[i + 1]
    mid = (y + nxt) / 2
    is_seam = any(abs(mid - s) < 0.007 for s in SEAMS)
    is_band = BAND_Y[0] <= mid <= BAND_Y[1]
    r = R - 0.004 if is_seam else R
    prof.append((r, y, SEAM if is_seam else BAND if is_band else PAINT))
prof.append((R, TAIL_START, PAINT))
# keep seam grooves as separate radius steps
lathe(bm, prof, SEG, cap_start=False, cap_end=False)
body = finalize_pbr(bm, "body", root, sharp_angle_deg=60)

# ---------------------------------------------------------------------------------------------- tail cone + engine exit
bm = new_bm()
tail = []
for k in range(7):
    t = k / 6
    y = TAIL_START + t * (HALF - 0.06 - TAIL_START)
    r = R - (R - NOZZLE_R - 0.02) * (t ** 1.6)
    tail.append((r, y, PAINT if t < 0.7 else METAL))
lathe(bm, tail, SEG, cap_start=False, cap_end=False)
tailcone = finalize_pbr(bm, "tailcone", root)

bm = new_bm()
nz = [(NOZZLE_R + 0.02, HALF - 0.06, METAL), (NOZZLE_R, HALF, METAL), (NOZZLE_R - 0.02, HALF, METAL),
      (NOZZLE_R - 0.03, HALF - 0.18, INTAKE), (0.0, HALF - 0.2, INTAKE)]
lathe(bm, nz, SEG, cap_start=False, cap_end=False)
nozzle = finalize_pbr(bm, "nozzle", root, sharp_angle_deg=25)


# ---------------------------------------------------------------------------------------------- lifting surfaces
def airfoil_section(le, te, span_pos, z, t, outward):
    """Symmetric 6-point airfoil-ish loop at spanwise x = span_pos (outward = ±1), chord along +Y."""
    c = te - le
    pts = [(0.0, 0.0), (0.12, 0.5), (0.4, 1.0), (1.0, 0.0), (0.4, -1.0), (0.12, -0.5)]
    return [Vector((span_pos * outward, le + u * c, z + v * t / 2)) for u, v in pts]


def surface(bm, sections, mat):
    loops = [[bm.verts.new(v) for v in s] for s in sections]
    n = len(loops[0])
    for a, b in zip(loops, loops[1:]):
        for k in range(n):
            k2 = (k + 1) % n
            _face(bm, [a[k], a[k2], b[k2], b[k]], mat)
    _face(bm, list(reversed(loops[0])), mat)
    _face(bm, loops[-1], mat)


bm = new_bm()
half_span = WING_SPAN / 2
root_x = math.sqrt(max(0.0, R * R - WING_Z * WING_Z)) - 0.02
for side in (-1, 1):
    secs = []
    for k in range(4):
        t = k / 3
        x = root_x + t * (half_span - root_x)
        chord = WING_ROOT_CHORD + t * (WING_TIP_CHORD - WING_ROOT_CHORD)
        le = WING_LE_Y + t * 0.05  # slight sweep
        thick = WING_T * (1 - 0.35 * t)
        secs.append(airfoil_section(le, le + chord, x, WING_Z, thick, side))
    surface(bm, secs, PAINT)
wings = finalize_pbr(bm, "wings", root, smooth=True, sharp_angle_deg=30)

bm = new_bm()
for k in range(4):  # X tail: fins at 45°, 135°, 225°, 315°
    a = math.radians(45 + 90 * k)
    rot = Matrix.Rotation(a, 4, "Y")
    secs = []
    for j in range(3):
        t = j / 2
        span = (R - 0.03) * (1 - t) + (R + FIN_SPAN) * t
        le = FIN_ROOT_LE + t * (FIN_TIP_LE - FIN_ROOT_LE)
        te = FIN_ROOT_TE + t * (FIN_TIP_TE - FIN_ROOT_TE)
        # local fin: span along +X, thickness along Z, then rotate around the body axis (Y)
        loop = airfoil_section(le, te, span, 0.0, 0.022 * (1 - 0.4 * t), 1)
        secs.append([rot @ v for v in loop])
    surface(bm, secs, PAINT)
fins = finalize_pbr(bm, "fins", root, smooth=True, sharp_angle_deg=30)

# ---------------------------------------------------------------------------------------------- ventral turbofan intake
bm = new_bm()
IN_Y0, IN_Y1 = 0.78, 1.62
IN_W, IN_H = 0.24, 0.13
zb = -math.sqrt(R * R - (IN_W / 2) ** 2) + 0.01  # attach line on the belly
ramp = []
for k in range(6):
    t = k / 5
    y = IN_Y0 + t * (IN_Y1 - IN_Y0)
    h = IN_H * (1 - t ** 1.8)               # scoop fairs back into the belly
    w = IN_W * (1 - 0.25 * t)
    ramp.append([Vector((-w / 2, y, zb)), Vector((w / 2, y, zb)), Vector((w / 2, y, zb - h)), Vector((-w / 2, y, zb - h))])
loops = [[bm.verts.new(v) for v in s] for s in ramp]
for a, b in zip(loops, loops[1:]):
    for k in range(4):
        k2 = (k + 1) % 4
        _face(bm, [a[k], a[k2], b[k2], b[k]], PAINT)
# open mouth (dark interior)
lip = loops[0]
inner = [bm.verts.new(v.co + Vector((0, 0.08, 0)) + (Vector((0, 0, zb - IN_H / 2)) - Vector((0, 0, v.co.z))) * 0.25) for v in lip]
for k in range(4):
    k2 = (k + 1) % 4
    _face(bm, [lip[k2], lip[k], inner[k], inner[k2]], INTAKE)
_face(bm, list(reversed(inner)), INTAKE)
intake = finalize_pbr(bm, "intake", root, smooth=False)

# ---------------------------------------------------------------------------------------------- solid rocket booster
bm = new_bm()
b0, b1 = HALF, HALF + BOOSTER_LEN
bp = [(R - 0.01, b0, SEAM), (R, b0 + 0.02, BOOSTER), (R, b1 - 0.16, BOOSTER), (R - 0.02, b1 - 0.1, BOOSTER),
      (0.2, b1 - 0.04, METAL), (0.17, b1, METAL), (0.15, b1, INTAKE), (0.12, b1 - 0.12, INTAKE), (0.0, b1 - 0.14, INTAKE)]
lathe(bm, bp, SEG, cap_start=True, cap_end=False)
booster = finalize_pbr(bm, "booster", root, sharp_angle_deg=40)

socket("socket_exhaust", HALF + SOCKET_GAP, root)
socket("socket_booster", HALF + BOOSTER_LEN + SOCKET_GAP, root)

tris = sum(len(p.vertices) - 2 for ob in coll.objects if ob.type == "MESH" for p in ob.data.polygons)
print("tomahawk built:", len([o for o in coll.objects if o.type == "MESH"]), "meshes,", tris, "tris")


def export_tomahawk(repo_dir):
    """Exports the "tomahawk" collection to public/assets/models/tomahawk.glb (call after building)."""
    import os

    out = os.path.join(repo_dir, "public", "assets", "models", "tomahawk.glb")
    prev_scene = bpy.context.window.scene
    bpy.context.window.scene = scene
    try:
        bpy.ops.object.select_all(action="DESELECT")
        objs = list(coll.all_objects)
        for ob in objs:
            ob.select_set(True)
        bpy.context.view_layer.objects.active = root
        opts = dict(export_format="GLB", use_selection=True, use_active_scene=True, export_apply=True, export_yup=True,
                    export_cameras=False, export_lights=False, export_animations=False)
        props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
        bpy.ops.export_scene.gltf(filepath=out, **{k: v for k, v in opts.items() if k in props})
    finally:
        bpy.context.window.scene = prev_scene
    print("exported", out, os.path.getsize(out), "bytes")
