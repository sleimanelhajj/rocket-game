"""
Mk1 Dart — Stage 1 player missile (original design). Run inside Blender with `KIT` = path of lowpoly_kit.py:
    exec(open(KIT).read()); exec(open(THIS).read())

Early-era guided missile: tangent-ogive nose with seeker window, yellow warhead band, white body with
panel lines, cable raceway and launch lugs, long-chord mid-body wings, red clipped-delta tail control fins,
boat-tail and nozzle. Length 3.2 m, body radius 0.17 m, origin = centre of mass, nose toward -Y.
Parts are separate meshes under the root empty `mk1_dart` so upgrades can swap them.
"""
import math

from mathutils import Matrix, Vector

L = 3.2
R = 0.17
HALF = L / 2  # nose tip at y = -HALF, nozzle exit at y = +HALF
SEG = 16

NOSE_LEN = 0.70
NOSE_BASE = -HALF + NOSE_LEN  # -0.90
WARHEAD_END = -0.60
BODY_END = 1.30
UMBILICAL_Y = 0.62  # between wing trailing edge and fin leading edge (launcher mast reaches it)

coll = bpy.data.collections.get("mk1_dart") or bpy.data.collections.new("mk1_dart")
if coll.name not in bpy.context.scene.collection.children:
    bpy.context.scene.collection.children.link(coll)
for ob in list(coll.objects):
    bpy.data.objects.remove(ob, do_unlink=True)

root = empty("mk1_dart", (0, 0, 0), collection=coll, size=0.3, display="PLAIN_AXES")


# ---- nose: tangent ogive + dark seeker window at the tip ---------------------------------------
def ogive_r(x):  # x = distance from tip
    rho = (R * R + NOSE_LEN * NOSE_LEN) / (2 * R)
    return math.sqrt(rho * rho - (NOSE_LEN - x) ** 2) + R - rho


bm = new_bm()
xs = [0.0, 0.035, 0.10, 0.19, 0.30, 0.43, 0.57, NOSE_LEN]
prof = []
for i, x in enumerate(reversed(xs)):  # base -> tip
    y = -HALF + x
    r = ogive_r(x) if x > 0 else 0.0
    if x == 0.035:
        pal = GLASS
    elif x == 0.0:
        pal = GLASS
    else:
        pal = OFF_WHITE
    prof.append((r, y, pal))
# blunt seeker window: replace the sharp tip with a small flat disc
prof[-1] = (0.0, -HALF + 0.012, GLASS)
lathe(bm, prof, SEG, cap_start=True)
nose = finalize(bm, "nose", root, coll)

# ---- warhead band: yellow section with dark joint rings --------------------------------------------
bm = new_bm()
rb = R + 0.003
lathe(bm, [
    (R - 0.004, NOSE_BASE, GUNMETAL),
    (rb, NOSE_BASE + 0.012, YELLOW),
    (rb, WARHEAD_END - 0.012, GUNMETAL),
    (R - 0.004, WARHEAD_END, GUNMETAL),
], SEG)
warhead = finalize(bm, "warhead", root, coll)

# ---- body: cylinder with recessed panel lines, raceway, launch lugs, umbilical ---------------------
bm = new_bm()
grooves = [-0.25, 0.30, 0.85]  # panel-line stations
gw, gd = 0.014, 0.006
prof = [(R, WARHEAD_END, OFF_WHITE)]
for g in grooves:
    prof += [(R, g - gw / 2, GUNMETAL), (R - gd, g - gw / 2, GUNMETAL), (R - gd, g + gw / 2, GUNMETAL), (R, g + gw / 2, OFF_WHITE)]
prof.append((R, BODY_END, OFF_WHITE))
# phase puts a vertex column straight up (+Z) and on the fin diagonals
lathe(bm, prof, SEG, phase=0.0)

# cable raceway along the top (+Z), tapered ends
y0, y1 = -0.50, 1.18
race = [(-0.028, R - 0.01), (0.028, R - 0.01), (0.020, R + 0.026), (-0.020, R + 0.026)]
loops = loft(bm, [
    [Vector((x * 0.4, y0 - 0.04, z if z < R else R + 0.004)) for x, z in race],
    [Vector((x, y0 + 0.06, z)) for x, z in race],
    [Vector((x, y1 - 0.06, z)) for x, z in race],
    [Vector((x * 0.4, y1 + 0.04, z if z < R else R + 0.004)) for x, z in race],
], LIGHT_GREY)

# launch lugs on the belly (-Z): T-shaped hangers that ride the launcher rail
for ly in (-0.20, 0.78):
    box(bm, (0, ly, -R - 0.018), (0.045, 0.10, 0.05), GUNMETAL)
    box(bm, (0, ly, -R - 0.050), (0.10, 0.12, 0.022), GUNMETAL)

# umbilical connector on the right side
box(bm, (R + 0.012, UMBILICAL_Y, 0.0), (0.04, 0.12, 0.07), BLACK)
body = finalize(bm, "body", root, coll)

# ---- mid-body wings: long-chord, low-aspect, X configuration ----------------------------------------
WING_ANGLES = [math.radians(a) for a in (45, 135, 225, 315)]
bm = new_bm()
for a in WING_ANGLES:
    secs = fin_sections(root_le=-0.38, root_te=0.42, tip_le=0.16, tip_te=0.42,
                        r_root=R - 0.01, r_tip=R + 0.24, t_root=0.026, t_tip=0.012, angle_rad=a)
    loft(bm, secs, OFF_WHITE)
    # dark tip cap stripe
    tip_secs = fin_sections(root_le=0.16, root_te=0.42, tip_le=0.17, tip_te=0.42,
                            r_root=R + 0.24, r_tip=R + 0.252, t_root=0.012, t_tip=0.010, angle_rad=a)
    loft(bm, tip_secs, GUNMETAL)
wings = finalize(bm, "wings", root, coll)

# ---- tail control fins: clipped delta, red, aligned with the wings ---------------------------------
bm = new_bm()
for a in WING_ANGLES:
    secs = fin_sections(root_le=0.98, root_te=1.40, tip_le=1.25, tip_te=1.42,
                        r_root=R - 0.01, r_tip=R + 0.30, t_root=0.028, t_tip=0.012, angle_rad=a, le_frac=0.22)
    loft(bm, secs, RED)
    # actuator fairing at the fin root
    radial = Vector((math.cos(a), 0, math.sin(a)))
    m = Matrix.Translation(radial * (R + 0.004)) @ Matrix.Rotation(-a + math.pi / 2, 4, "Y")
    box(bm, (0, 1.20, 0), (0.05, 0.30, 0.03), GUNMETAL, matrix=m, taper_top=(0.6, 0.8))
fins = finalize(bm, "fins", root, coll)

# ---- nozzle: boat-tail + flared bell with dark throat ------------------------------------------------
bm = new_bm()
lathe(bm, [
    (R - 0.002, BODY_END - 0.02, GUNMETAL),
    (R - 0.002, 1.38, GUNMETAL),
    (0.150, 1.46, GUNMETAL),
    (0.118, 1.50, STEEL),
    (0.128, HALF, BLACK),
    (0.108, HALF, BLACK),
    (0.070, 1.52, BLACK),
    (0.0, 1.50, BLACK),
], SEG)
nozzle = finalize(bm, "nozzle", root, coll)

# ---- sockets ----------------------------------------------------------------------------------------
sock = empty("socket_exhaust", (0, HALF, 0), parent=root, collection=coll, size=0.15)
sock.rotation_euler = (math.radians(-90), 0, 0)  # local +Z (Blender) points out of the nozzle (+Y)

parts = [nose, warhead, body, wings, fins, nozzle]
print("mk1_dart tris:", {p.name: tri_count([p]) for p in parts}, "total", tri_count(parts))
