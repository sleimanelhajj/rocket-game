"""Laboratory shell and instrument banks in Blender. Coordinates use Y up."""
from pathlib import Path
from collections import defaultdict
import bpy
import bmesh
from mathutils import Matrix

bpy.ops.wm.read_factory_settings(use_empty=True)
parts = defaultdict(bmesh.new)


def box(mat, x, y, z, w, h, d):
    transform = Matrix.Translation((x, -z, y)) @ Matrix.Diagonal((w, d, h, 1))
    bmesh.ops.create_cube(parts[mat], size=1, matrix=transform)


def disc(mat, y, r, h):
    bmesh.ops.create_cone(parts[mat], cap_ends=True, segments=64, radius1=r,
                          radius2=r, depth=h, matrix=Matrix.Translation((0, 0, y)))


for i in range(-6, 6):
    box('porcelain', i+.5, 2.5, -4, .987, 5, .18)
    for z in range(-4, 8):
        box('graphite', i+.5, -.06, z, .987, .12, .987)
        box('steel', i+.5, 5, z, .99, .12, .99)

for s in (-1, 1):
    for z in range(-3, 8, 2):
        box('porcelain', s*6, 2.5, z, .2, 5, 1.97)
        box('graphite', s*5.8, 2.5, z, .25, 5, .32)
        box('ice', s*5.66, 2.5, z, .04, 3.8, .09)
        box('ice', s*3, 4.9, z, 3.8, .08, .28)
    for x in (1.85, 3.95):
        box('graphite', s*x, 2.6, -3.72, 2, 1.42, .25)
        box('ice', s*x, 1.78, -3.7, 1.9, .045, .22)
    for j in range(10):
        x = s*(.32+j*.55)
        box('steel', x, .57, -3.24, .54, 1.13, 1.15)
        for k in range(3):
            box('porcelain', x, .25+k*.32, -2.65, .52, .29, .05)
            box('graphite', x, .33+k*.32, -2.6, .25, .045, .05)
        box('graphite', x, 1.17, -3.2, .55, .1, 1.35)
        for k in range(4):
            box('mint' if (j+k)%3 else 'gold', x-.18+k*.12, 1.4, -2.95, .06, .32, .06)
            box('steel', x-.18+k*.12, 1.59, -2.95, .08, .07, .08)
        box('steel', x, 1.32, -2.95, .52, .16, .18)
    for z in (-1.6, .4, 2.4, 4.4):
        x = s*3.6
        box('porcelain', x, .55, z, 1.38, 1.1, 1.9)
        box('graphite', x, 1.15, z, 1.5, .1, 1.98)
        box('mint', x-s*.71, 1, z, .04, .05, 1.8)
        for k in range(7):
            box('steel', x, 1.9, z-.78+k*.26, .46, 1.4, .245)
            box('gold', x-s*.24, 2.1, z-.78+k*.26, .05, .6, .07)
    box('mint', s*1.55, .01, 1.5, .05, .01, 9)
    for z in (-.52, .52):
        box('steel', s*1.07, 2.5, z, .14, 4.96, .18)
        box('mint', s*1.07, 2.5, z+.099, .041, 3, .02)

for y, r, h, mat in [
    (.13,1.33,.26,'steel'),(.33,1.19,.16,'mint'),(.66,1.24,.57,'porcelain'),
    (1,1.3,.13,'graphite'),(1.1,1,.07,'ice'),(1.19,.92,.12,'steel'),
    (1.27,.72,.08,'mint'),(4.1,.82,.12,'mint'),(4.26,1.1,.22,'steel'),
    (4.43,1.17,.12,'mint'),(4.73,1.25,.46,'porcelain')]:
    disc(mat, y, r, h)

for name, bm in parts.items():
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    mesh.materials.append(bpy.data.materials.new(name))
    if name in ('steel', 'graphite', 'porcelain'):
        mod = obj.modifiers.new('Machined edges', 'BEVEL')
        mod.width = .015
        mod.segments = 2

out = Path(__file__).resolve().parents[1] / 'broadcast/research.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_apply=True)
