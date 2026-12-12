"""
Scatter props for the island: Tree_Pine, Tree_Broadleaf, Rock_A  ->  public/assets/models/scatter-01.glb
Spec: docs/specs/scatter.md. Run inside Blender 5.x; set P (this folder, forward slashes, trailing /) first:
    P = "<repo>/assets-src/blender/"; exec(open(P + "build_scatter_01.py").read())

Non-destructive: builds in a temporary scene, exports, writes only these objects to ../scatter-01.blend,
then removes the temporary scene. Deterministic (fixed random seed). Blender +Z up; origin = ground contact.
"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Vector

REPO = os.path.normpath(os.path.join(P, "..", ".."))
GLB = os.path.join(REPO, "public", "assets", "models", "scatter-01.glb")
BLEND = os.path.join(REPO, "assets-src", "scatter-01.blend")
rng = random.Random(20261211)

COLORS = {  # sRGB hex
    "Bark": 0x5A4232,
    "Needles": 0x2E5534,
    "Leaves": 0x557F36,
    "Rock": 0x75695C,
}


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def material(name):
    mat = bpy.data.materials.get("scatter_" + name) or bpy.data.materials.new("scatter_" + name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    h = COLORS[name]
    rgb = [srgb_to_linear(((h >> s) & 0xFF) / 255) for s in (16, 8, 0)]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.9
    return mat


def ring(bm, z, r, n, jitter=0.0, twist=0.0, zjit=0.0):
    out = []
    for k in range(n):
        a = twist + 2 * math.pi * k / n
        rr = r * (1 + rng.uniform(-jitter, jitter))
        out.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), z + rng.uniform(-zjit, zjit))))
    return out


def trunk(bm, mat_idx, h, r0, r1, n=5):
    lo, hi = ring(bm, -0.4, r0, n), ring(bm, h, r1, n)
    for k in range(n):
        f = bm.faces.new((lo[k], lo[(k + 1) % n], hi[(k + 1) % n], hi[k]))
        f.material_index = mat_idx


def cone_tier(bm, mat_idx, base_z, r, top_z, n, twist):
    """Drooping foliage tier: jittered rim, raised underside centre, offset apex."""
    rim = ring(bm, base_z, r, n, jitter=0.16, twist=twist, zjit=0.18)
    apex = bm.verts.new((rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), top_z))
    under = bm.verts.new((0, 0, base_z + (top_z - base_z) * 0.28))
    for k in range(n):
        a, b = rim[k], rim[(k + 1) % n]
        bm.faces.new((a, b, apex)).material_index = mat_idx
        bm.faces.new((b, a, under)).material_index = mat_idx


def blob(bm, mat_idx, centre, radii, jitter=0.18):
    """Lumpy crown: icosphere (20 faces) with per-vertex jitter, scaled to an ellipsoid."""
    res = bmesh.ops.create_icosphere(bm, subdivisions=1 if radii[0] > 2.2 else 0, radius=1.0)
    for v in res["verts"]:
        s = 1 + rng.uniform(-jitter, jitter)
        v.co = Vector((v.co.x * radii[0] * s + centre[0], v.co.y * radii[1] * s + centre[1], v.co.z * radii[2] * s + centre[2]))
    for f in {f for v in res["verts"] for f in v.link_faces}:
        f.material_index = mat_idx


def finish(name, bm, mats, x_offset):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(material(m))
    for p in me.polygons:
        p.use_smooth = False
    ob = bpy.data.objects.new(name, me)
    ob.location.x = x_offset
    bpy.context.scene.collection.objects.link(ob)
    return ob


def build_pine():
    bm = bmesh.new()
    trunk(bm, 0, 2.4, 0.3, 0.16)
    tiers = [(1.5, 2.5, 5.0), (3.4, 1.95, 6.8), (5.2, 1.4, 8.3), (6.8, 0.8, 9.4)]
    for k, (z, r, top) in enumerate(tiers):
        cone_tier(bm, 1, z, r, top, 7, twist=k * 0.45)
    return finish("Tree_Pine", bm, ["Bark", "Needles"], 0)


def build_broadleaf():
    bm = bmesh.new()
    trunk(bm, 0, 3.6, 0.34, 0.2)
    # a short side branch so the crown isn't a ball on a stick
    br_lo = ring(bm, 2.2, 0.14, 4)
    br_hi = [bm.verts.new(v.co + Vector((1.1, 0.3, 1.3))) for v in br_lo]
    for k in range(4):
        bm.faces.new((br_lo[k], br_lo[(k + 1) % 4], br_hi[(k + 1) % 4], br_hi[k])).material_index = 0
    blob(bm, 1, (0.0, 0.0, 5.2), (2.5, 2.3, 1.9))
    blob(bm, 1, (1.3, 0.5, 4.4), (1.6, 1.5, 1.3))
    blob(bm, 1, (-0.9, -0.8, 4.6), (1.5, 1.4, 1.2))
    return finish("Tree_Broadleaf", bm, ["Bark", "Leaves"], 8)


def build_rock():
    bm = bmesh.new()
    res = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    for v in res["verts"]:
        s = 1 + rng.uniform(-0.28, 0.28)
        v.co = Vector((v.co.x * 1.7 * s, v.co.y * 1.3 * s, v.co.z * 1.05 * s + 0.45))
    # flatten facets: collapse some edges to get a chiselled boulder (~40 tris)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(11), verts=bm.verts, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for f in bm.faces:
        f.material_index = 0
    return finish("Rock_A", bm, ["Rock"], 16)


prev_scene = bpy.context.window.scene
scene = bpy.data.scenes.new("scatter_01_build")
bpy.context.window.scene = scene
try:
    objs = [build_pine(), build_broadleaf(), build_rock()]
    for ob in objs:
        tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        print(ob.name, "tris", tris)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    opts = dict(export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                export_cameras=False, export_lights=False, export_animations=False)
    bpy.ops.export_scene.gltf(filepath=GLB, **{k: v for k, v in opts.items() if k in props})
    print("exported", GLB, os.path.getsize(GLB), "bytes")
    bpy.data.libraries.write(BLEND, set(objs), fake_user=True)
    print("saved", BLEND)
finally:
    if not globals().get("KEEP_SCENE", False):  # set KEEP_SCENE = True to inspect the build scene
        for ob in list(scene.objects):
            me = ob.data
            bpy.data.objects.remove(ob, do_unlink=True)
            if me and me.users == 0:
                bpy.data.meshes.remove(me)
        bpy.context.window.scene = prev_scene
        bpy.data.scenes.remove(scene)
