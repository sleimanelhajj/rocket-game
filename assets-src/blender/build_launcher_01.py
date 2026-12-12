"""
Launcher 01 — towed tandem-axle rail launcher (original design). Run inside Blender after lowpoly_kit.py.

Origin = ground contact under the trailer centre, +Z up, firing direction -Y.
The elevating rail is pitched 45 deg (ground-launched Tomahawk-class angle); `socket_rail` marks where the
missile's airframe centre sits (3.6 m above ground = LAUNCHER_CONFIG.railHeightM). The missile's belly
(radius 0.26 m) rests on the rail top, 0.28 m below the missile axis. The rail is long enough for the
6.25 m Tomahawk with booster (missile-tomahawk.md).
"""
import math

from mathutils import Matrix, Vector

ELEV = math.radians(45)
SOCKET = Vector((0.0, -0.95, 3.6))
LUG_DROP = 0.28  # missile axis -> rail top (Tomahawk body radius 0.26 m + shoe)
RAIL_HALF = 2.7
DECK_Z = 1.00
WHEEL_R = 0.46
WHEEL_YS = (0.90, 1.85)
WHEEL_X = 1.33

coll = bpy.data.collections.get("launcher_01") or bpy.data.collections.new("launcher_01")
if coll.name not in bpy.context.scene.collection.children:
    bpy.context.scene.collection.children.link(coll)
for ob in list(coll.objects):
    bpy.data.objects.remove(ob, do_unlink=True)

root = empty("launcher_01", (0, 0, 0), collection=coll, size=0.5, display="PLAIN_AXES")
RAIL_M = Matrix.Translation(SOCKET) @ Matrix.Rotation(-ELEV, 4, "X")  # local -Y = missile forward, +Z = up


def rail_pt(y, z):
    return RAIL_M @ Vector((0, y, z))


PIVOT = rail_pt(RAIL_HALF - 0.1, -0.50)
TT_Y = PIVOT.y  # turntable centred under the pivot

# ---- chassis: deck, frame rails, axles, drawbar, outriggers, deck equipment --------------------
bm = new_bm()
box(bm, (0, 0, DECK_Z), (2.3, 5.0, 0.14), OLIVE)
for x in (-0.55, 0.55):
    box(bm, (x, 0, DECK_Z - 0.20), (0.18, 4.9, 0.26), OLIVE_DARK)
for wy in WHEEL_YS:
    box(bm, (0, wy, WHEEL_R), (2.45, 0.10, 0.10), GUNMETAL)  # axle beam
    for x in (-0.55, 0.55):
        box(bm, (x, wy, 0.62), (0.12, 0.75, 0.07), GUNMETAL)  # leaf spring
        box(bm, (x, wy, 0.54), (0.08, 0.08, 0.16), GUNMETAL)  # spring hanger
# fenders over the outboard tandem wheels
fy = sum(WHEEL_YS) / 2
for sx in (-1, 1):
    box(bm, (sx * WHEEL_X, fy, DECK_Z + 0.02), (0.40, 2.05, 0.05), OLIVE_DARK)
    for ey in (-1, 1):
        box(bm, (sx * WHEEL_X, fy + ey * 1.07, DECK_Z - 0.12), (0.40, 0.05, 0.30), OLIVE_DARK)
# deck edge trim
for x in (-1.15, 1.15):
    box(bm, (x, 0, DECK_Z + 0.09), (0.06, 5.0, 0.04), OLIVE_DARK)
# hazard stripes on the front edge
for i in range(6):
    box(bm, (-0.95 + i * 0.38, -2.51, DECK_Z), (0.38, 0.02, 0.12), ORANGE if i % 2 == 0 else BLACK)
# tail lights
for x in (-1.0, 1.0):
    box(bm, (x, 2.51, DECK_Z), (0.16, 0.03, 0.07), DARK_RED)
# A-frame drawbar + tow eye + jockey wheel leg
for x in (-0.55, 0.55):
    cyl_between(bm, (x, 2.45, DECK_Z - 0.22), (0, 3.55, 0.62), 0.05, OLIVE_DARK, 6)
box(bm, (0, 3.68, 0.62), (0.06, 0.22, 0.14), GUNMETAL)
cyl_between(bm, (0, 3.25, 0.75), (0, 3.25, 0.16), 0.045, GUNMETAL, 6)
box(bm, (0, 3.25, 0.12), (0.05, 0.20, 0.08), GUNMETAL)
# outrigger stabiliser jacks at the four corners
for sx in (-1, 1):
    for sy, cy in ((-1, -2.15), (1, 2.25)):
        arm_in = Vector((sx * 1.0, cy, DECK_Z - 0.06))
        arm_out = Vector((sx * 1.62, cy + sy * 0.25, DECK_Z - 0.06))
        cyl_between(bm, arm_in, arm_out, 0.07, OLIVE_DARK, 6)
        cyl_between(bm, arm_out + Vector((0, 0, 0.10)), Vector((arm_out.x, arm_out.y, 0.40)), 0.075, OLIVE_DARK, 8)
        cyl_between(bm, Vector((arm_out.x, arm_out.y, 0.42)), Vector((arm_out.x, arm_out.y, 0.06)), 0.045, STEEL, 8)
        box(bm, (arm_out.x, arm_out.y, 0.03), (0.36, 0.36, 0.06), GUNMETAL, taper_top=(0.7, 0.7))
# deck equipment: generator / fire-control box, cable reel, tool chest
gen = Vector((-0.70, -1.55, DECK_Z + 0.07))
box(bm, gen + Vector((0, 0, 0.27)), (0.65, 0.95, 0.54), OLIVE_DARK, taper_top=(0.92, 0.95))
for i in range(4):
    box(bm, gen + Vector((0.33, -0.27 + i * 0.18, 0.30)), (0.02, 0.10, 0.28), BLACK)  # vents
box(bm, gen + Vector((-0.1, 0.0, 0.57)), (0.25, 0.30, 0.06), GUNMETAL)  # exhaust cap
reel_c = (0.72, -1.70, DECK_Z + 0.32)
cylinder_x(bm, reel_c, 0.26, 0.34, OLIVE_DARK, 12, hub=(0.12, GUNMETAL))
for x in (0.52, 0.92):
    box(bm, (x, -1.70, DECK_Z + 0.17), (0.04, 0.30, 0.25), GUNMETAL)
box(bm, (0.80, 2.05, DECK_Z + 0.21), (0.45, 0.75, 0.28), KHAKI, taper_top=(0.95, 0.95))
box(bm, (-0.80, 2.05, DECK_Z + 0.16), (0.40, 0.55, 0.18), OLIVE_DARK)  # battery box
chassis = finalize(bm, "chassis", root, coll)

# ---- wheels -----------------------------------------------------------------------------------------
bm = new_bm()
for wy in WHEEL_YS:
    for x in (-WHEEL_X, WHEEL_X):
        cylinder_x(bm, (x, wy, WHEEL_R), WHEEL_R, 0.32, RUBBER, 14, hub=(0.26, OLIVE_DARK))
wheels = finalize(bm, "wheels", root, coll)

# ---- turntable + trunnion yoke + elevation ram cylinder -----------------------------------------------
bm = new_bm()
up = Matrix.Translation(Vector((0, TT_Y, 0))) @ Matrix.Rotation(math.radians(90), 4, "X")
tt_top = DECK_Z + 0.07 + 0.30
lathe(bm, [
    (0.78, DECK_Z + 0.07, STEEL),
    (0.78, DECK_Z + 0.13, STEEL),
    (0.70, DECK_Z + 0.13, OLIVE),
    (0.70, tt_top, OLIVE),
], 16, up)
# trunnion cheeks reaching up to the pivot axle
for x in (-0.30, 0.30):
    box(bm, (x, TT_Y, (tt_top + PIVOT.z + 0.15) / 2), (0.07, 0.85, PIVOT.z + 0.15 - tt_top), OLIVE_DARK, taper_top=(1.0, 0.35))
cylinder_x(bm, PIVOT, 0.09, 0.74, GUNMETAL, 10)
# ram barrel (lower part of the hydraulic elevation cylinder)
ram_base = Vector((0, TT_Y - 0.62, tt_top))
ram_top = rail_pt(0.2, -0.52)
ram_mid = ram_base.lerp(ram_top, 0.58)
box(bm, ram_base + Vector((0, 0, -0.02)), (0.26, 0.22, 0.18), GUNMETAL)
cyl_between(bm, ram_base, ram_mid, 0.085, OLIVE_DARK, 8)
turntable = finalize(bm, "turntable", root, coll)

# ---- rail arm: beam, launch track, ribs, umbilical mast, ram rod (all in rail space) ---------------------
bm = new_bm()
L2 = RAIL_HALF
box(bm, (0, 0, -LUG_DROP - 0.025), (0.14, 2 * L2, 0.05), STEEL, RAIL_M)  # T-track the lugs ride on
box(bm, (0, 0, -LUG_DROP - 0.05 - 0.11), (0.30, 2 * L2, 0.22), OLIVE, RAIL_M, taper_top=(0.75, 1.0))
box(bm, (0, 0, -LUG_DROP - 0.05 - 0.24), (0.20, 2 * L2 - 0.2, 0.06), OLIVE_DARK, RAIL_M)
for i in range(9):
    y = -L2 + 0.3 + i * (2 * L2 - 0.6) / 8
    for x in (-0.155, 0.155):
        box(bm, (x, y, -LUG_DROP - 0.16), (0.03, 0.06, 0.20), OLIVE_DARK, RAIL_M)
box(bm, (0, -L2 - 0.03, -LUG_DROP - 0.10), (0.24, 0.06, 0.18), ORANGE, RAIL_M)  # front rail-end marker
box(bm, (0, L2 - 0.1, -LUG_DROP - 0.36), (0.16, 0.26, 0.14), GUNMETAL, RAIL_M)  # pivot lug
# umbilical mast from the beam side up to the missile's side connector (missile-local y = 0.62, x = R)
box(bm, (0.22, 0.62, -0.34), (0.08, 0.10, 0.10), GUNMETAL, RAIL_M)
box(bm, (0.27, 0.62, -0.14), (0.05, 0.08, 0.30), BLACK, RAIL_M)
# ram rod (upper part of the elevation cylinder)
cyl_between(bm, ram_mid - (ram_top - ram_base).normalized() * 0.15, ram_top, 0.045, STEEL, 8)
box(bm, (0, 0.2, -0.50), (0.14, 0.16, 0.10), GUNMETAL, RAIL_M)
rail = finalize(bm, "rail", root, coll)

sock = empty("socket_rail", SOCKET, parent=root, collection=coll, size=0.4)
sock.rotation_euler = (-ELEV, 0, 0)

parts = [chassis, wheels, turntable, rail]
print("launcher tris:", {p.name: tri_count([p]) for p in parts}, "total", tri_count(parts))
print("pivot", tuple(round(c, 3) for c in PIVOT), "ram_top", tuple(round(c, 3) for c in ram_top))
